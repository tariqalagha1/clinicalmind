"""
ClinicalMind AI - Handover Agent
Generates SBAR-compliant nursing shift handover reports
"""
from typing import Dict, List, Optional, Any
from datetime import datetime
from enum import Enum


class HandoverStatus(Enum):
    DRAFT = "draft"
    PENDING_APPROVAL = "pending_approval"
    APPROVED = "approved"


class HandoverAgent:
    """
    Specialist Agent: Shift Handover Report Generation
    - Processes nursing notes and patient data
    - Generates SBAR format reports (Situation, Background, Assessment, Recommendation)
    - Extracts pending tasks and critical flags
    - CBAHI compliant documentation
    - Requires Charge Nurse approval before finalization
    """
    
    def __init__(self, llm=None):
        self.llm = llm
    
    async def process(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Generate structured handover report
        
        Args:
            input_data: {
                "ward": str,
                "shift": str,  # morning, evening, night
                "outgoing_nurse_id": str,
                "patients": List[Dict],
                "nursing_notes": Dict[str, str],  # patient_id -> notes
                "care_plans": Dict[str, List]  # patient_id -> pending tasks
            }
        
        Returns:
            SBAR formatted handover report
        """
        ward = input_data.get("ward", "")
        shift = input_data.get("shift", "")
        patients = input_data.get("patients", [])
        nursing_notes = input_data.get("nursing_notes", {})
        care_plans = input_data.get("care_plans", {})
        
        # Generate per-patient handover entries
        patient_handovers = []
        critical_patients = []
        
        for patient in patients:
            patient_id = patient.get("id")
            handover_entry = self._generate_patient_handover(
                patient,
                nursing_notes.get(patient_id, ""),
                care_plans.get(patient_id, [])
            )
            patient_handovers.append(handover_entry)
            
            if handover_entry.get("is_critical"):
                critical_patients.append(handover_entry)
        
        # Generate ward-level summary
        ward_summary = self._generate_ward_summary(patient_handovers, ward, shift)
        
        # Compile full report
        report = {
            "ward": ward,
            "shift": shift,
            "generated_at": datetime.utcnow().isoformat(),
            "outgoing_shift": shift,
            "incoming_shift": self._get_next_shift(shift),
            "summary": ward_summary,
            "critical_patients": critical_patients,
            "patient_handovers": patient_handovers,
            "statistics": {
                "total_patients": len(patients),
                "critical_count": len(critical_patients),
                "pending_medications": sum(
                    len(p.get("pending_medications", [])) 
                    for p in patient_handovers
                ),
                "open_orders": sum(
                    len(p.get("open_orders", [])) 
                    for p in patient_handovers
                )
            },
            "status": HandoverStatus.DRAFT.value,
            "requires_approval": True,
            "approval_by": "charge_nurse"
        }
        
        return report
    
    def _generate_patient_handover(
        self, 
        patient: Dict, 
        notes: str,
        care_plan: List[Dict]
    ) -> Dict[str, Any]:
        """Generate SBAR handover for a single patient"""
        
        # Extract pending tasks
        pending_meds = [t for t in care_plan if t.get("type") == "medication" and not t.get("completed")]
        open_orders = [t for t in care_plan if t.get("type") == "order" and not t.get("completed")]
        
        # Determine critical flags
        is_critical = (
            patient.get("acuity") == "critical" or
            any(t.get("priority") == "urgent" for t in care_plan) or
            any(kw in notes.lower() for kw in ["deterioration", "deteriorating", "تدهور", "حرج"])
        )
        
        # Generate SBAR sections
        situation = self._generate_situation(patient, notes)
        background = self._generate_background(patient)
        assessment = self._generate_assessment(patient, notes)
        recommendation = self._generate_recommendation(patient, pending_meds, open_orders)
        
        return {
            "patient_id": patient.get("id"),
            "patient_name": patient.get("full_name"),
            "mrn": patient.get("mrn"),
            "bed_number": patient.get("bed_number"),
            "diagnosis": patient.get("diagnosis"),
            "is_critical": is_critical,
            
            # SBAR Structure
            "situation": situation,
            "background": background,
            "assessment": assessment,
            "recommendation": recommendation,
            
            # Task tracking
            "pending_medications": pending_meds,
            "open_orders": open_orders,
            "deterioration_flags": self._extract_deterioration_flags(notes),
            
            # Metadata
            "last_updated": datetime.utcnow().isoformat()
        }
    
    def _generate_situation(self, patient: Dict, notes: str) -> str:
        """Generate Situation section"""
        diagnosis = patient.get("diagnosis", "غير محدد")
        bed = patient.get("bed_number", "")
        
        situation = f"المريض في السرير {bed}، التشخيص: {diagnosis}. "
        
        # Add recent changes from notes
        if notes:
            # Extract key phrases (simplified)
            key_phrases = []
            if any(kw in notes.lower() for kw in ["pain", "ألم"]):
                key_phrases.append("يشكو من ألم")
            if any(kw in notes.lower() for kw in ["fever", "حمى", "سخونة"]):
                key_phrases.append("يعاني من حمى")
            if any(kw in notes.lower() for kw in ["stable", "مستقر"]):
                key_phrases.append("حالته مستقرة")
            
            if key_phrases:
                situation += " | ".join(key_phrases)
        
        return situation
    
    def _generate_background(self, patient: Dict) -> str:
        """Generate Background section"""
        parts = []
        
        admission_date = patient.get("admission_date")
        if admission_date:
            parts.append(f"تاريخ الدخول: {admission_date}")
        
        allergies = patient.get("allergies", [])
        if allergies:
            parts.append(f"حساسية: {', '.join(allergies)}")
        
        if not parts:
            parts.append("لا يوجد تاريخ مرضي مهم مسجل")
        
        return " | ".join(parts)
    
    def _generate_assessment(self, patient: Dict, notes: str) -> str:
        """Generate Assessment section"""
        assessments = []
        
        # Vital signs trend (from notes)
        if any(kw in notes.lower() for kw in ["stable", "مستقر"]):
            assessments.append("العلامات الحيوية مستقرة")
        elif any(kw in notes.lower() for kw in ["unstable", "غير مستقر"]):
            assessments.append("العلامات الحيوية غير مستقرة - يحتاج مراقبة دقيقة")
        
        # Pain assessment
        if any(kw in notes.lower() for kw in ["pain", "ألم"]):
            assessments.append("الألم يحتاج تقييماً إضافياً")
        
        if not assessments:
            assessments.append("الحالة العامة مقبولة")
        
        return " | ".join(assessments)
    
    def _generate_recommendation(
        self, 
        patient: Dict, 
        pending_meds: List[Dict],
        open_orders: List[Dict]
    ) -> str:
        """Generate Recommendation section"""
        recommendations = []
        
        # Pending medications
        if pending_meds:
            med_names = [m.get("name", "دواء") for m in pending_meds[:3]]
            recommendations.append(f"إعطاء الأدوية المعلقة: {', '.join(med_names)}")
        
        # Open orders
        if open_orders:
            order_types = list(set(o.get("type", "order") for o in open_orders))
            recommendations.append(f"متابعة الطلبات المفتوحة: {', '.join(order_types)}")
        
        # General recommendations based on acuity
        if patient.get("acuity") == "critical":
            recommendations.append("مراقبة مستمرة - فحص العلامات الحيوية كل ساعة")
        
        if not recommendations:
            recommendations.append("متابعة الرعاية الروتينية")
        
        return " | ".join(recommendations)
    
    def _extract_deterioration_flags(self, notes: str) -> List[str]:
        """Extract deterioration indicators from notes"""
        flags = []
        
        deterioration_keywords = [
            (["deterioration", "worsening", "تدهور"], "تدهور الحالة"),
            (["confusion", "ارتباك"], "ارتباك"),
            (["chest pain", "ألم صدري"], "ألم صدري"),
            (["shortness of breath", "ضيق تنفس"], "ضيق تنفس"),
            (["low bp", "انخفاض ضغط"], "انخفاض ضغط الدم"),
        ]
        
        notes_lower = notes.lower()
        for keywords, flag in deterioration_keywords:
            if any(kw in notes_lower for kw in keywords):
                flags.append(flag)
        
        return flags
    
    def _generate_ward_summary(
        self, 
        patient_handovers: List[Dict], 
        ward: str,
        shift: str
    ) -> str:
        """Generate ward-level summary"""
        total = len(patient_handovers)
        critical = len([p for p in patient_handovers if p.get("is_critical")])
        pending_meds = sum(len(p.get("pending_medications", [])) for p in patient_handovers)
        
        summary = f"تقرير تسليم وردية {shift} للقسم {ward}. "
        summary += f"إجمالي المرضى: {total}. "
        
        if critical > 0:
            summary += f"⚠️ {critical} مرضى في حالة حرجة. "
        
        if pending_meds > 0:
            summary += f"📋 {pending_meds} أدوية معلقة. "
        
        return summary
    
    def _get_next_shift(self, current_shift: str) -> str:
        """Determine next shift"""
        shift_order = {
            "morning": "evening",
            "evening": "night",
            "night": "morning",
            "صباحية": "مسائية",
            "مسائية": "ليلية",
            "ليلية": "صباحية"
        }
        return shift_order.get(current_shift, "next_shift")
    
    def validate_sbar(self, handover_entry: Dict) -> Dict[str, Any]:
        """
        Validate SBAR completeness per CBAHI standards
        
        Returns validation result
        """
        required_fields = ["situation", "background", "assessment", "recommendation"]
        missing = []
        
        for field in required_fields:
            if not handover_entry.get(field) or len(handover_entry[field]) < 5:
                missing.append(field)
        
        # Check for critical omissions
        warnings = []
        if handover_entry.get("is_critical") and not handover_entry.get("deterioration_flags"):
            warnings.append("Critical patient without deterioration flags documented")
        
        if not handover_entry.get("pending_medications") and not handover_entry.get("open_orders"):
            warnings.append("No pending tasks documented - verify completeness")
        
        return {
            "valid": len(missing) == 0,
            "missing_fields": missing,
            "warnings": warnings,
            "cbahi_compliant": len(missing) == 0 and len(warnings) == 0
        }


# Singleton instance
handover_agent = HandoverAgent()
