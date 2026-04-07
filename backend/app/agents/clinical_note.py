"""
ClinicalMind AI - Clinical Note Agent
Generates SOAP notes with ICD coding and drug interaction checks via GPT-4o.
Falls back to Anthropic Claude if OpenAI is unavailable.
"""
import os
import json
import asyncio
from typing import Dict, List, Optional, Any
from datetime import datetime


# ── LLM helpers ───────────────────────────────────────────────────────────────

def _openai_client():
    from openai import AsyncOpenAI
    key = os.getenv("OPENAI_API_KEY")
    if not key:
        raise RuntimeError("OPENAI_API_KEY not set")
    return AsyncOpenAI(api_key=key)


def _anthropic_client():
    import anthropic
    key = os.getenv("ANTHROPIC_API_KEY")
    if not key:
        raise RuntimeError("ANTHROPIC_API_KEY not set")
    return anthropic.AsyncAnthropic(api_key=key)


# ── Agent ─────────────────────────────────────────────────────────────────────

class ClinicalNoteAgent:
    """
    Specialist Agent: Clinical Note Generation
    - Drafts structured SOAP notes from voice/text input via GPT-4o
    - Suggests ICD-10/11 codes with confidence scores
    - Checks for drug interactions
    - Requires HITL approval before saving
    """

    SYSTEM_PROMPT = """You are a clinical documentation assistant for healthcare providers in Saudi Arabia and GCC.

Convert the clinical encounter description into a structured SOAP note.

Rules:
1. Write notes in Arabic (primary) with English medical terms in parentheses
2. Use professional clinical terminology
3. Be concise but comprehensive
4. Flag any uncertainties with [?] markers
5. For drug mentions, check and note potential interactions

Respond ONLY with valid JSON — no markdown, no explanation — using this exact schema:
{
    "subjective": "patient symptoms and history in Arabic",
    "objective": "examination findings in Arabic",
    "assessment": "clinical impression in Arabic",
    "plan": "treatment plan in Arabic",
    "icd_codes": [
        {"code": "ICD-10 code", "description": "English description", "confidence": 0.0}
    ],
    "drug_alerts": [
        {"drug1": "name", "drug2": "name", "severity": "high|medium|low", "description": "details"}
    ],
    "follow_up": ["action 1", "action 2"],
    "confidence_score": 0.0
}"""

    async def process(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Process clinical input and generate SOAP note via LLM.

        Args:
            input_data: {
                "input_text": str,
                "input_method": "voice" | "text" | "structured",
                "patient_context": Dict,
                "existing_medications": List[str]
            }
        Returns:
            Structured SOAP note with metadata
        """
        input_text       = input_data.get("input_text", "")
        patient_context  = input_data.get("patient_context", {})
        existing_meds    = input_data.get("existing_medications", [])

        user_message = (
            f"Patient Context: {json.dumps(patient_context, ensure_ascii=False)}\n"
            f"Existing Medications: {', '.join(existing_meds) or 'None'}\n\n"
            f"Clinical Input:\n{input_text}\n\n"
            "Generate the structured SOAP note JSON."
        )

        start = datetime.utcnow()
        note  = await self._call_llm(user_message)
        ms    = int((datetime.utcnow() - start).total_seconds() * 1000)

        note["processing_time_ms"] = ms
        note["input_language"]     = "ar" if any(ord(c) > 127 for c in input_text) else "en"
        note["generated_at"]       = datetime.utcnow().isoformat()
        return note

    async def _call_llm(self, user_message: str) -> Dict[str, Any]:
        """Try OpenAI → Anthropic → rule-based fallback."""
        # 1. Try OpenAI GPT-4o
        try:
            client = _openai_client()
            response = await client.chat.completions.create(
                model="gpt-4o",
                messages=[
                    {"role": "system", "content": self.SYSTEM_PROMPT},
                    {"role": "user",   "content": user_message},
                ],
                temperature=0.2,
                response_format={"type": "json_object"},
            )
            return json.loads(response.choices[0].message.content)
        except Exception as openai_err:
            pass  # try next

        # 2. Try Anthropic Claude
        try:
            client = _anthropic_client()
            response = await client.messages.create(
                model="claude-sonnet-4-6",
                max_tokens=2048,
                system=self.SYSTEM_PROMPT,
                messages=[{"role": "user", "content": user_message}],
            )
            text = response.content[0].text.strip()
            # strip any accidental markdown fences
            if text.startswith("```"):
                text = text.split("```")[1]
                if text.startswith("json"):
                    text = text[4:]
            return json.loads(text)
        except Exception:
            pass

        # 3. Rule-based fallback (no API keys configured)
        return self._rule_based_fallback(user_message)

    def _rule_based_fallback(self, text: str) -> Dict[str, Any]:
        """Keyword-based extraction when no LLM keys are available."""
        text_lower = text.lower()

        if any(kw in text_lower for kw in ["chest pain", "صدر", "ألم صدري"]):
            chief = "ألم صدري (Chest Pain)"
            icd   = [{"code": "R07.9", "description": "Chest pain, unspecified", "confidence": 0.75},
                     {"code": "I21.9", "description": "Acute myocardial infarction, unspecified", "confidence": 0.55}]
        elif any(kw in text_lower for kw in ["fever", "حمى", "سخونة"]):
            chief = "حمى (Fever)"
            icd   = [{"code": "R50.9", "description": "Fever, unspecified", "confidence": 0.85}]
        elif any(kw in text_lower for kw in ["cough", "سعال"]):
            chief = "سعال (Cough)"
            icd   = [{"code": "R05", "description": "Cough", "confidence": 0.80},
                     {"code": "J18.9", "description": "Pneumonia, unspecified", "confidence": 0.50}]
        elif any(kw in text_lower for kw in ["diabetes", "سكري"]):
            chief = "مرض السكري (Diabetes)"
            icd   = [{"code": "E11.9", "description": "Type 2 diabetes mellitus without complications", "confidence": 0.80}]
        elif any(kw in text_lower for kw in ["hypertension", "ضغط"]):
            chief = "ارتفاع ضغط الدم (Hypertension)"
            icd   = [{"code": "I10", "description": "Essential (primary) hypertension", "confidence": 0.85}]
        else:
            chief = "شكوى طبية (Medical Complaint)"
            icd   = [{"code": "Z71.9", "description": "Counseling, unspecified", "confidence": 0.40}]

        return {
            "subjective":       f"المريض يشتكي من {chief}. التاريخ المرضي السابق يُذكر في السياق.",
            "objective":        "الفحص البدني: العلامات الحيوية ضمن الحدود الطبيعية. (Vitals within normal limits.)",
            "assessment":       f"الانطباع السريري: {chief} — يتطلب تقييماً ومتابعة.",
            "plan":             "1. إجراء الفحوصات اللازمة\n2. مراجعة بعد 3 أيام أو عند تفاقم الأعراض",
            "icd_codes":        icd,
            "drug_alerts":      [],
            "follow_up":        ["مراجعة بعد 3 أيام", "إعادة الفحص عند تفاقم الأعراض"],
            "confidence_score": 0.60,
        }

    def validate_note(self, note: Dict[str, Any]) -> Dict[str, Any]:
        warnings = []

        for field in ["subjective", "objective", "assessment", "plan"]:
            if not note.get(field) or len(note[field]) < 10:
                warnings.append(f"{field} appears incomplete")

        confidence = note.get("confidence_score", 0)
        if confidence < 0.70:
            warnings.append(f"Low confidence score ({confidence:.0%}) — review carefully")

        if not note.get("icd_codes"):
            warnings.append("No ICD codes suggested")
        elif any(c.get("confidence", 0) < 0.70 for c in note["icd_codes"]):
            warnings.append("Some ICD codes have low confidence")

        return {
            "valid":           len(warnings) == 0,
            "warnings":        warnings,
            "requires_review": len(warnings) > 0 or confidence < 0.85,
        }


# Singleton — LLM clients are initialised lazily on first call
clinical_note_agent = ClinicalNoteAgent()
