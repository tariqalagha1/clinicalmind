"""
ClinicalMind AI - Handover Agent
Generates SBAR-compliant nursing shift handover reports via GPT-4o.
Falls back to Anthropic → rule-based when no LLM keys are present.
"""
import os
import json
from typing import Dict, List, Any
from datetime import datetime
from enum import Enum


class HandoverStatus(Enum):
    DRAFT            = "draft"
    PENDING_APPROVAL = "pending_approval"
    APPROVED         = "approved"


# ── LLM helpers ───────────────────────────────────────────────────────────────

SBAR_SYSTEM = """You are a clinical documentation specialist for a Saudi hospital.

Given a patient's data and nursing notes, generate a SBAR handover entry.

Respond ONLY with valid JSON — no markdown, no explanation — using this schema:
{
    "situation":      "Situation section in Arabic",
    "background":     "Background section in Arabic",
    "assessment":     "Assessment section in Arabic",
    "recommendation": "Recommendation section in Arabic",
    "deterioration_flags": ["flag 1", "flag 2"]
}

Rules:
- Write in Arabic with English clinical terms in parentheses where appropriate
- Be concise and action-oriented
- Highlight critical changes or pending tasks clearly
"""


async def _sbar_from_llm(patient: Dict, notes: str, care_plan: List) -> Dict[str, Any]:
    """Call LLM to generate SBAR sections. Returns dict or raises."""
    user_msg = (
        f"Patient: {json.dumps(patient, ensure_ascii=False)}\n"
        f"Nursing notes: {notes or 'None provided'}\n"
        f"Care plan tasks: {json.dumps(care_plan, ensure_ascii=False)}\n\n"
        "Generate the SBAR JSON for this patient's handover."
    )

    # 1. OpenAI GPT-4o
    try:
        from openai import AsyncOpenAI
        key = os.getenv("OPENAI_API_KEY")
        if key:
            client   = AsyncOpenAI(api_key=key)
            response = await client.chat.completions.create(
                model="gpt-4o",
                messages=[
                    {"role": "system", "content": SBAR_SYSTEM},
                    {"role": "user",   "content": user_msg},
                ],
                temperature=0.2,
                response_format={"type": "json_object"},
            )
            return json.loads(response.choices[0].message.content)
    except Exception:
        pass

    # 2. Anthropic Claude
    try:
        import anthropic
        key = os.getenv("ANTHROPIC_API_KEY")
        if key:
            client   = anthropic.AsyncAnthropic(api_key=key)
            response = await client.messages.create(
                model="claude-sonnet-4-6",
                max_tokens=1024,
                system=SBAR_SYSTEM,
                messages=[{"role": "user", "content": user_msg}],
            )
            text = response.content[0].text.strip()
            if text.startswith("```"):
                text = text.split("```")[1]
                if text.startswith("json"):
                    text = text[4:]
            return json.loads(text)
    except Exception:
        pass

    return {}   # signal to fall back to rule-based


# ── Agent ─────────────────────────────────────────────────────────────────────

class HandoverAgent:
    """
    Specialist Agent: Shift Handover Report Generation
    - LLM-powered SBAR sections (OpenAI → Anthropic → rule-based)
    - Extracts pending medications and open orders
    - CBAHI-compliant documentation
    - Requires Charge Nurse approval before finalization
    """

    async def process(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        ward          = input_data.get("ward", "")
        shift         = input_data.get("shift", "")
        patients      = input_data.get("patients", [])
        nursing_notes = input_data.get("nursing_notes", {})
        care_plans    = input_data.get("care_plans", {})

        patient_handovers = []
        critical_patients = []

        for patient in patients:
            pid   = patient.get("id")
            notes = nursing_notes.get(pid, "")
            plan  = care_plans.get(pid, [])
            entry = await self._generate_patient_handover(patient, notes, plan)
            patient_handovers.append(entry)
            if entry.get("is_critical"):
                critical_patients.append(entry)

        ward_summary = self._ward_summary(patient_handovers, ward, shift)

        return {
            "ward":             ward,
            "shift":            shift,
            "generated_at":     datetime.utcnow().isoformat(),
            "outgoing_shift":   shift,
            "incoming_shift":   self._next_shift(shift),
            "summary":          ward_summary,
            "critical_patients":  critical_patients,
            "patient_handovers":  patient_handovers,
            "statistics": {
                "total_patients":    len(patients),
                "critical_count":    len(critical_patients),
                "pending_medications": sum(
                    len(p.get("pending_medications", [])) for p in patient_handovers
                ),
                "open_orders": sum(
                    len(p.get("open_orders", [])) for p in patient_handovers
                ),
            },
            "status":           HandoverStatus.DRAFT.value,
            "requires_approval": True,
            "approval_by":      "charge_nurse",
        }

    async def _generate_patient_handover(
        self, patient: Dict, notes: str, care_plan: List
    ) -> Dict[str, Any]:
        pending_meds = [t for t in care_plan if t.get("type") == "medication" and not t.get("completed")]
        open_orders  = [t for t in care_plan if t.get("type") == "order"      and not t.get("completed")]

        is_critical = (
            patient.get("acuity") == "critical"
            or any(t.get("priority") == "urgent" for t in care_plan)
            or any(kw in notes.lower() for kw in ["deterioration", "deteriorating", "تدهور", "حرج"])
        )

        # Try LLM first
        llm_sbar = await _sbar_from_llm(patient, notes, care_plan)

        if llm_sbar.get("situation"):
            situation      = llm_sbar["situation"]
            background     = llm_sbar["background"]
            assessment     = llm_sbar["assessment"]
            recommendation = llm_sbar["recommendation"]
            det_flags      = llm_sbar.get("deterioration_flags", [])
        else:
            # Rule-based fallback
            situation      = self._situation(patient, notes)
            background     = self._background(patient)
            assessment     = self._assessment(patient, notes)
            recommendation = self._recommendation(patient, pending_meds, open_orders)
            det_flags      = self._deterioration_flags(notes)

        return {
            "patient_id":   patient.get("id"),
            "patient_name": patient.get("full_name"),
            "mrn":          patient.get("mrn"),
            "bed_number":   patient.get("bed_number"),
            "diagnosis":    patient.get("diagnosis"),
            "is_critical":  is_critical,
            "situation":      situation,
            "background":     background,
            "assessment":     assessment,
            "recommendation": recommendation,
            "pending_medications":  pending_meds,
            "open_orders":          open_orders,
            "deterioration_flags":  det_flags,
            "last_updated":         datetime.utcnow().isoformat(),
        }

    # ── Rule-based fallbacks ──────────────────────────────────────────────────

    def _situation(self, patient: Dict, notes: str) -> str:
        bed   = patient.get("bed_number", "")
        diag  = patient.get("diagnosis", "غير محدد")
        parts = [f"المريض في السرير {bed}، التشخيص: {diag}."]
        if notes:
            if any(kw in notes.lower() for kw in ["pain", "ألم"]):
                parts.append("يشكو من ألم.")
            if any(kw in notes.lower() for kw in ["fever", "حمى"]):
                parts.append("يعاني من حمى.")
            if any(kw in notes.lower() for kw in ["stable", "مستقر"]):
                parts.append("حالته مستقرة.")
        return " ".join(parts)

    def _background(self, patient: Dict) -> str:
        parts = []
        if patient.get("admission_date"):
            parts.append(f"تاريخ الدخول: {patient['admission_date']}")
        if patient.get("allergies"):
            parts.append(f"حساسية: {', '.join(patient['allergies'])}")
        return " | ".join(parts) or "لا يوجد تاريخ مرضي مهم مسجل"

    def _assessment(self, patient: Dict, notes: str) -> str:
        parts = []
        nl = notes.lower()
        if any(kw in nl for kw in ["stable", "مستقر"]):
            parts.append("العلامات الحيوية مستقرة")
        elif any(kw in nl for kw in ["unstable", "غير مستقر"]):
            parts.append("العلامات الحيوية غير مستقرة — يحتاج مراقبة دقيقة")
        if any(kw in nl for kw in ["pain", "ألم"]):
            parts.append("الألم يحتاج تقييماً إضافياً")
        return " | ".join(parts) or "الحالة العامة مقبولة"

    def _recommendation(self, patient: Dict, pending_meds: List, open_orders: List) -> str:
        parts = []
        if pending_meds:
            names = [m.get("name", "دواء") for m in pending_meds[:3]]
            parts.append(f"إعطاء الأدوية المعلقة: {', '.join(names)}")
        if open_orders:
            types = list({o.get("type", "order") for o in open_orders})
            parts.append(f"متابعة الطلبات: {', '.join(types)}")
        if patient.get("acuity") == "critical":
            parts.append("مراقبة مستمرة — فحص العلامات الحيوية كل ساعة")
        return " | ".join(parts) or "متابعة الرعاية الروتينية"

    def _deterioration_flags(self, notes: str) -> List[str]:
        flags = []
        nl    = notes.lower()
        checks = [
            (["deterioration", "worsening", "تدهور"],  "تدهور الحالة"),
            (["confusion", "ارتباك"],                   "ارتباك ذهني"),
            (["chest pain", "ألم صدري"],                "ألم صدري"),
            (["shortness of breath", "ضيق تنفس"],       "ضيق تنفس"),
            (["low bp", "انخفاض ضغط"],                  "انخفاض ضغط الدم"),
        ]
        for keywords, flag in checks:
            if any(kw in nl for kw in keywords):
                flags.append(flag)
        return flags

    def _ward_summary(self, handovers: List, ward: str, shift: str) -> str:
        total        = len(handovers)
        critical_n   = sum(1 for p in handovers if p.get("is_critical"))
        pending_meds = sum(len(p.get("pending_medications", [])) for p in handovers)
        s = f"تقرير تسليم وردية {shift} — القسم {ward}. إجمالي المرضى: {total}."
        if critical_n:
            s += f" ⚠️ {critical_n} مرضى في حالة حرجة."
        if pending_meds:
            s += f" 📋 {pending_meds} أدوية معلقة."
        return s

    def _next_shift(self, shift: str) -> str:
        order = {
            "morning":  "evening",  "evening": "night",  "night": "morning",
            "صباحية":  "مسائية",   "مسائية": "ليلية",  "ليلية": "صباحية",
        }
        return order.get(shift, "next_shift")

    def validate_sbar(self, entry: Dict) -> Dict[str, Any]:
        missing = [
            f for f in ["situation", "background", "assessment", "recommendation"]
            if not entry.get(f) or len(entry[f]) < 5
        ]
        warnings = []
        if entry.get("is_critical") and not entry.get("deterioration_flags"):
            warnings.append("Critical patient without deterioration flags documented")
        if not entry.get("pending_medications") and not entry.get("open_orders"):
            warnings.append("No pending tasks documented — verify completeness")
        return {
            "valid":           len(missing) == 0,
            "missing_fields":  missing,
            "warnings":        warnings,
            "cbahi_compliant": len(missing) == 0 and len(warnings) == 0,
        }


# Singleton
handover_agent = HandoverAgent()
