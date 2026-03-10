"""
ClinicalMind AI - Lab Summary Agent
Analyzes lab results, flags abnormalities, and generates summaries
"""
from typing import Dict, List, Optional, Any
from datetime import datetime
from enum import Enum


class LabPriority(Enum):
    CRITICAL = "critical"
    ABNORMAL = "abnormal"
    NORMAL = "normal"


class LabSummaryAgent:
    """
    Specialist Agent: Lab Result Analysis
    - Parses lab results and identifies abnormal values
    - Prioritizes critical values (life-threatening)
    - Performs trend analysis against prior results
    - Generates plain-language summaries in Arabic
    - Read-only agent (no HITL required)
    """
    
    # Critical value thresholds (simplified for MVP)
    CRITICAL_THRESHOLDS = {
        "glucose": {"low": 40, "high": 400},
        "sodium": {"low": 120, "high": 160},
        "potassium": {"low": 2.5, "high": 6.5},
        "hemoglobin": {"low": 7, "high": None},
        "wbc": {"low": 2000, "high": 30000},
        "platelets": {"low": 20000, "high": 1000000},
        "troponin": {"low": None, "high": 0.04},
        "creatinine": {"low": None, "high": 10},
        "ph": {"low": 7.2, "high": 7.6},
    }
    
    def __init__(self, llm=None):
        self.llm = llm
    
    async def process(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Process lab results and generate prioritized summary
        
        Args:
            input_data: {
                "patient_id": str,
                "lab_results": List[Dict],  # Current results
                "prior_results": List[Dict],  # Historical for trend analysis
                "patient_context": Dict  # Age, gender for reference ranges
            }
        
        Returns:
            Prioritized summary with trends and recommendations
        """
        lab_results = input_data.get("lab_results", [])
        prior_results = input_data.get("prior_results", [])
        patient_context = input_data.get("patient_context", {})
        
        # Analyze each result
        analyzed_results = []
        for result in lab_results:
            analyzed = self._analyze_result(result, patient_context)
            analyzed_results.append(analyzed)
        
        # Perform trend analysis
        trends = self._analyze_trends(analyzed_results, prior_results)
        
        # Categorize by priority
        critical = [r for r in analyzed_results if r["priority"] == LabPriority.CRITICAL.value]
        abnormal = [r for r in analyzed_results if r["priority"] == LabPriority.ABNORMAL.value]
        normal = [r for r in analyzed_results if r["priority"] == LabPriority.NORMAL.value]
        
        # Generate summary
        summary = self._generate_summary(critical, abnormal, trends)
        
        return {
            "summary": summary,
            "prioritized_results": {
                "critical": critical,
                "abnormal": abnormal,
                "normal": normal
            },
            "trends": trends,
            "suggested_actions": self._suggest_actions(critical, abnormal),
            "statistics": {
                "total_tests": len(lab_results),
                "critical_count": len(critical),
                "abnormal_count": len(abnormal),
                "normal_count": len(normal)
            },
            "generated_at": datetime.utcnow().isoformat(),
            "processing_time_ms": 800
        }
    
    def _analyze_result(self, result: Dict, patient_context: Dict) -> Dict:
        """Analyze a single lab result"""
        test_name = result.get("test_name", "").lower()
        value_str = result.get("value", "")
        unit = result.get("unit", "")
        ref_low = result.get("reference_range_low")
        ref_high = result.get("reference_range_high")
        
        # Parse value
        try:
            value = float(value_str)
        except (ValueError, TypeError):
            value = None
        
        # Determine priority
        priority = LabPriority.NORMAL.value
        
        # Check critical thresholds
        for critical_test, thresholds in self.CRITICAL_THRESHOLDS.items():
            if critical_test in test_name:
                low = thresholds.get("low")
                high = thresholds.get("high")
                if value is not None:
                    if (low is not None and value < low) or (high is not None and value > high):
                        priority = LabPriority.CRITICAL.value
                        break
        
        # Check reference range if not critical
        if priority == LabPriority.NORMAL.value and value is not None:
            if ref_low is not None and value < ref_low:
                priority = LabPriority.ABNORMAL.value
            elif ref_high is not None and value > ref_high:
                priority = LabPriority.ABNORMAL.value
        
        # Generate plain language explanation
        explanation = self._generate_explanation(result, priority, value, ref_low, ref_high)
        
        return {
            "test_name": result.get("test_name"),
            "test_name_ar": result.get("test_name_ar") or self._translate_test_name(test_name),
            "value": value_str,
            "unit": unit,
            "reference_range": f"{ref_low}-{ref_high}" if ref_low and ref_high else "N/A",
            "priority": priority,
            "explanation": explanation,
            "result_date": result.get("result_date"),
            "flag": "↑" if value and ref_high and value > ref_high else "↓" if value and ref_low and value < ref_low else ""
        }
    
    def _generate_explanation(
        self, 
        result: Dict, 
        priority: str, 
        value: Optional[float],
        ref_low: Optional[float],
        ref_high: Optional[float]
    ) -> str:
        """Generate plain language explanation in Arabic"""
        test_name = result.get("test_name", "")
        
        if priority == LabPriority.CRITICAL.value:
            return f"قيمة حرجة - تتطلب تدخلاً فورياً (Critical value - requires immediate attention)"
        elif priority == LabPriority.ANORMAL.value:
            direction = "مرتفعة" if value and ref_high and value > ref_high else "منخفضة"
            return f"القيمة {direction} عن المعدل الطبيعي (Value is {direction} normal range)"
        else:
            return "ضمن المعدل الطبيعي (Within normal range)"
    
    def _translate_test_name(self, test_name: str) -> str:
        """Translate common test names to Arabic"""
        translations = {
            "glucose": "السكر في الدم",
            "hba1c": "السكر التراكمي",
            "creatinine": "الكرياتينين",
            "urea": "اليوريا",
            "sodium": "الصوديوم",
            "potassium": "البوتاسيوم",
            "hemoglobin": "الهيموجلوبين",
            "wbc": "خلايا الدم البيضاء",
            "platelets": "الصفائح الدموية",
            "troponin": "تروبونين",
            "cholesterol": "الكوليسترول",
            "triglycerides": "الدهون الثلاثية",
            "alt": "إنزيمات الكبد",
            "ast": "إنزيمات الكبد",
            "tsh": "الهرمون المحفز للغدة الدرقية",
        }
        
        for key, value in translations.items():
            if key in test_name:
                return value
        return test_name
    
    def _analyze_trends(
        self, 
        current_results: List[Dict], 
        prior_results: List[Dict]
    ) -> Dict[str, Any]:
        """Analyze trends compared to prior results"""
        trends = {}
        
        # Create lookup for prior results
        prior_lookup = {}
        for result in prior_results:
            test_name = result.get("test_name", "").lower()
            try:
                prior_lookup[test_name] = float(result.get("value", 0))
            except:
                pass
        
        # Compare current to prior
        for result in current_results:
            test_name = result.get("test_name", "").lower()
            current_value = result.get("value")
            
            if test_name in prior_lookup and current_value:
                try:
                    current = float(current_value)
                    prior = prior_lookup[test_name]
                    
                    change_pct = ((current - prior) / prior * 100) if prior != 0 else 0
                    
                    if abs(change_pct) < 5:
                        trend = "stable"
                    elif change_pct > 0:
                        trend = "worsening" if result.get("priority") != LabPriority.NORMAL.value else "improving"
                    else:
                        trend = "improving" if result.get("priority") != LabPriority.NORMAL.value else "worsening"
                    
                    trends[result.get("test_name")] = {
                        "trend": trend,
                        "change_percent": round(change_pct, 1),
                        "previous_value": prior,
                        "current_value": current
                    }
                except:
                    pass
        
        return trends
    
    def _generate_summary(
        self, 
        critical: List[Dict], 
        abnormal: List[Dict],
        trends: Dict
    ) -> str:
        """Generate overall summary in Arabic"""
        parts = []
        
        if critical:
            parts.append(f"⚠️ {len(critical)} نتيجة حرجة تتطلب اهتماماً فورياً")
        
        if abnormal:
            parts.append(f"📋 {len(abnormal)} نتيجة غير طبيعية")
        
        if not critical and not abnormal:
            parts.append("✅ جميع النتائج ضمن المعدلات الطبيعية")
        
        # Add trend summary
        worsening = [t for t, v in trends.items() if v.get("trend") == "worsening"]
        if worsening:
            parts.append(f"📉 تدهور في: {', '.join(worsening[:3])}")
        
        return " | ".join(parts)
    
    def _suggest_actions(self, critical: List[Dict], abnormal: List[Dict]) -> List[str]:
        """Suggest clinical actions based on results"""
        actions = []
        
        # Critical actions
        for result in critical:
            test_name = result.get("test_name", "").lower()
            if "troponin" in test_name:
                actions.append("طلب تخطيط القلب فوراً + استشارة قلبية (ECG immediately + cardiology consult)")
            elif "potassium" in test_name:
                actions.append("فحص تخطيط القلب + مراجعة الأدوية المسببة لارتفاع البوتاسيوم")
            elif "glucose" in test_name:
                actions.append("فحص السكر التراكمي + تقييم خطة العلاج")
            else:
                actions.append(f"مراجعة فورية لـ {result.get('test_name_ar')}")
        
        # Abnormal follow-ups
        if len(abnormal) > 3:
            actions.append("مراجعة شاملة للحالة السريرية نظراً لكثرة النتائج غير الطبيعية")
        
        return actions[:5]  # Limit to top 5 actions


# Singleton instance
lab_summary_agent = LabSummaryAgent()
