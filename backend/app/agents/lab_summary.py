"""
ClinicalMind AI - Lab Summary Agent
Analyzes lab results, flags abnormalities, and generates LLM-powered summaries.
"""
import os
import json
from typing import Dict, List, Optional, Any
from datetime import datetime
from enum import Enum


class LabPriority(Enum):
    CRITICAL = "critical"
    ABNORMAL = "abnormal"
    NORMAL   = "normal"


# ── LLM helpers ───────────────────────────────────────────────────────────────

async def _llm_narrative(prompt: str) -> str:
    """
    Ask the LLM for a short Arabic clinical narrative.
    Tries OpenAI → Anthropic → returns empty string on failure.
    """
    system = (
        "You are a clinical assistant. Respond ONLY in Arabic with a concise, "
        "professional plain-language summary (2-4 sentences) suitable for "
        "handover to the medical team. No JSON, no markdown."
    )

    # 1. OpenAI
    try:
        from openai import AsyncOpenAI
        key = os.getenv("OPENAI_API_KEY")
        if key:
            client   = AsyncOpenAI(api_key=key)
            response = await client.chat.completions.create(
                model="gpt-4o",
                messages=[
                    {"role": "system", "content": system},
                    {"role": "user",   "content": prompt},
                ],
                temperature=0.2,
                max_tokens=300,
            )
            return response.choices[0].message.content.strip()
    except Exception:
        pass

    # 2. Anthropic
    try:
        import anthropic
        key = os.getenv("ANTHROPIC_API_KEY")
        if key:
            client   = anthropic.AsyncAnthropic(api_key=key)
            response = await client.messages.create(
                model="claude-sonnet-4-6",
                max_tokens=300,
                system=system,
                messages=[{"role": "user", "content": prompt}],
            )
            return response.content[0].text.strip()
    except Exception:
        pass

    return ""


# ── Agent ─────────────────────────────────────────────────────────────────────

class LabSummaryAgent:
    """
    Specialist Agent: Lab Result Analysis
    - Rule-based critical/abnormal detection (fast, always runs)
    - LLM-powered Arabic clinical narrative (when API keys are available)
    - Trend analysis against prior results
    - Read-only agent (no HITL required)
    """

    CRITICAL_THRESHOLDS = {
        "glucose":    {"low": 40,    "high": 400},
        "sodium":     {"low": 120,   "high": 160},
        "potassium":  {"low": 2.5,   "high": 6.5},
        "hemoglobin": {"low": 7,     "high": None},
        "wbc":        {"low": 2000,  "high": 30000},
        "platelets":  {"low": 20000, "high": 1000000},
        "troponin":   {"low": None,  "high": 0.04},
        "creatinine": {"low": None,  "high": 10},
        "ph":         {"low": 7.2,   "high": 7.6},
    }

    async def process(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        lab_results     = input_data.get("lab_results", [])
        prior_results   = input_data.get("prior_results", [])
        patient_context = input_data.get("patient_context", {})

        # Rule-based analysis (always runs)
        analyzed = [self._analyze_result(r, patient_context) for r in lab_results]
        trends   = self._analyze_trends(analyzed, prior_results)

        critical = [r for r in analyzed if r["priority"] == LabPriority.CRITICAL.value]
        abnormal = [r for r in analyzed if r["priority"] == LabPriority.ABNORMAL.value]
        normal   = [r for r in analyzed if r["priority"] == LabPriority.NORMAL.value]

        rule_summary = self._rule_summary(critical, abnormal, trends)

        # LLM-powered narrative (enriches the rule summary)
        llm_narrative = ""
        if lab_results:
            narrative_prompt = (
                f"Patient context: {json.dumps(patient_context, ensure_ascii=False)}\n\n"
                f"Lab results summary:\n"
                f"- Critical values ({len(critical)}): "
                f"{', '.join(r['test_name'] for r in critical) or 'none'}\n"
                f"- Abnormal values ({len(abnormal)}): "
                f"{', '.join(r['test_name'] for r in abnormal) or 'none'}\n"
                f"- Normal ({len(normal)} tests)\n\n"
                "Write a concise Arabic clinical narrative for handover."
            )
            llm_narrative = await _llm_narrative(narrative_prompt)

        summary = llm_narrative if llm_narrative else rule_summary

        return {
            "summary": summary,
            "rule_summary": rule_summary,
            "prioritized_results": {
                "critical": critical,
                "abnormal": abnormal,
                "normal":   normal,
            },
            "trends":            trends,
            "suggested_actions": self._suggest_actions(critical, abnormal),
            "statistics": {
                "total_tests":    len(lab_results),
                "critical_count": len(critical),
                "abnormal_count": len(abnormal),
                "normal_count":   len(normal),
            },
            "generated_at":      datetime.utcnow().isoformat(),
            "processing_time_ms": 0,
        }

    def _analyze_result(self, result: Dict, patient_context: Dict) -> Dict:
        test_name = result.get("test_name", "").lower()
        value_str = result.get("value", "")
        unit      = result.get("unit", "")
        ref_low   = result.get("reference_range_low")
        ref_high  = result.get("reference_range_high")

        try:
            value = float(value_str)
        except (ValueError, TypeError):
            value = None

        priority = LabPriority.NORMAL.value

        for critical_test, thresholds in self.CRITICAL_THRESHOLDS.items():
            if critical_test in test_name and value is not None:
                lo = thresholds.get("low")
                hi = thresholds.get("high")
                if (lo is not None and value < lo) or (hi is not None and value > hi):
                    priority = LabPriority.CRITICAL.value
                    break

        if priority == LabPriority.NORMAL.value and value is not None:
            if ref_low is not None and value < ref_low:
                priority = LabPriority.ABNORMAL.value
            elif ref_high is not None and value > ref_high:
                priority = LabPriority.ABNORMAL.value

        explanation = self._explain(priority, value, ref_low, ref_high)
        flag = ""
        if value is not None:
            if ref_high is not None and value > ref_high:
                flag = "↑"
            elif ref_low is not None and value < ref_low:
                flag = "↓"

        return {
            "test_name":    result.get("test_name"),
            "test_name_ar": result.get("test_name_ar") or self._translate(test_name),
            "value":        value_str,
            "unit":         unit,
            "reference_range": f"{ref_low}-{ref_high}" if ref_low and ref_high else "N/A",
            "priority":     priority,
            "explanation":  explanation,
            "result_date":  result.get("result_date"),
            "flag":         flag,
        }

    def _explain(self, priority: str, value, ref_low, ref_high) -> str:
        if priority == LabPriority.CRITICAL.value:
            return "قيمة حرجة — تتطلب تدخلاً فورياً (Critical value — requires immediate attention)"
        if priority == LabPriority.ABNORMAL.value:
            direction = "مرتفعة" if (value and ref_high and value > ref_high) else "منخفضة"
            return f"القيمة {direction} عن المعدل الطبيعي (Value outside normal range)"
        return "ضمن المعدل الطبيعي (Within normal range)"

    def _translate(self, test_name: str) -> str:
        translations = {
            "glucose":       "السكر في الدم",
            "hba1c":         "السكر التراكمي",
            "creatinine":    "الكرياتينين",
            "urea":          "اليوريا",
            "sodium":        "الصوديوم",
            "potassium":     "البوتاسيوم",
            "hemoglobin":    "الهيموجلوبين",
            "wbc":           "خلايا الدم البيضاء",
            "platelets":     "الصفائح الدموية",
            "troponin":      "التروبونين",
            "cholesterol":   "الكوليسترول",
            "triglycerides": "الدهون الثلاثية",
            "alt":           "إنزيم ALT الكبدي",
            "ast":           "إنزيم AST الكبدي",
            "tsh":           "هرمون الغدة الدرقية",
        }
        for key, ar in translations.items():
            if key in test_name:
                return ar
        return test_name

    def _analyze_trends(self, current: List[Dict], prior: List[Dict]) -> Dict[str, Any]:
        prior_lookup = {}
        for r in prior:
            try:
                prior_lookup[r.get("test_name", "").lower()] = float(r.get("value", 0))
            except Exception:
                pass

        trends = {}
        for r in current:
            name = r.get("test_name", "").lower()
            if name not in prior_lookup:
                continue
            try:
                cur_val  = float(r["value"])
                prev_val = prior_lookup[name]
                pct      = ((cur_val - prev_val) / prev_val * 100) if prev_val != 0 else 0
                if abs(pct) < 5:
                    trend = "stable"
                elif pct > 0:
                    trend = "worsening" if r["priority"] != LabPriority.NORMAL.value else "improving"
                else:
                    trend = "improving" if r["priority"] != LabPriority.NORMAL.value else "worsening"
                trends[r.get("test_name")] = {
                    "trend":          trend,
                    "change_percent": round(pct, 1),
                    "previous_value": prev_val,
                    "current_value":  cur_val,
                }
            except Exception:
                pass
        return trends

    def _rule_summary(self, critical: List, abnormal: List, trends: Dict) -> str:
        parts = []
        if critical:
            parts.append(f"⚠️ {len(critical)} نتيجة حرجة تتطلب اهتماماً فورياً")
        if abnormal:
            parts.append(f"📋 {len(abnormal)} نتيجة غير طبيعية")
        if not critical and not abnormal:
            parts.append("✅ جميع النتائج ضمن المعدلات الطبيعية")
        worsening = [t for t, v in trends.items() if v.get("trend") == "worsening"]
        if worsening:
            parts.append(f"📉 تدهور في: {', '.join(worsening[:3])}")
        return " | ".join(parts)

    def _suggest_actions(self, critical: List, abnormal: List) -> List[str]:
        actions = []
        for r in critical:
            name = r.get("test_name", "").lower()
            if "troponin" in name:
                actions.append("تخطيط قلب فوري + استشارة قلبية (ECG + cardiology consult)")
            elif "potassium" in name:
                actions.append("تخطيط قلب + مراجعة الأدوية المرتبطة بالبوتاسيوم")
            elif "glucose" in name:
                actions.append("تقييم خطة علاج السكري + HbA1c")
            elif "hemoglobin" in name:
                actions.append("تقييم سبب الأنيميا + فحص الحديد")
            else:
                actions.append(f"مراجعة فورية: {r.get('test_name_ar', r.get('test_name'))}")
        if len(abnormal) > 3:
            actions.append("مراجعة شاملة للحالة — كثرة النتائج غير الطبيعية")
        return actions[:5]


# Singleton
lab_summary_agent = LabSummaryAgent()
