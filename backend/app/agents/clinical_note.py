"""
ClinicalMind AI - Clinical Note Agent
Generates SOAP notes with ICD coding and drug interaction checks
"""
from typing import Dict, List, Optional, Any
from datetime import datetime
import json

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.prompts import ChatPromptTemplate


class ClinicalNoteAgent:
    """
    Specialist Agent: Clinical Note Generation
    - Drafts structured SOAP notes from voice/text input
    - Suggests ICD-10/11 codes with confidence scores
    - Checks for drug interactions
    - Requires HITL approval before saving
    """
    
    SYSTEM_PROMPT = """You are a clinical documentation assistant for healthcare providers in Saudi Arabia and GCC.

Your task is to convert clinical encounter descriptions into structured SOAP notes.

Rules:
1. Generate notes in Arabic (primary) with English medical terms in parentheses
2. Use professional clinical terminology
3. Be concise but comprehensive
4. Flag any uncertainties with [?] markers
5. For drug mentions, note potential interactions

Output must be valid JSON with this structure:
{
    "subjective": " patient's symptoms and history in Arabic",
    "objective": "examination findings in Arabic", 
    "assessment": "clinical impression in Arabic",
    "plan": "treatment plan in Arabic",
    "icd_codes": [
        {"code": "ICD-10 code", "description": "English description", "confidence": 0.0-1.0}
    ],
    "drug_alerts": [
        {"drug1": "name", "drug2": "name", "severity": "high|medium|low", "description": "interaction details"}
    ],
    "follow_up": ["suggested actions"],
    "confidence_score": 0.0-1.0
}"""

    def __init__(self, llm=None):
        self.llm = llm  # In production: GPT-4o or Claude Sonnet
    
    async def process(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Process clinical input and generate SOAP note
        
        Args:
            input_data: {
                "input_text": str,  # Voice transcription or typed notes
                "input_method": "voice" | "text" | "structured",
                "patient_context": Dict,  # Age, gender, existing conditions
                "existing_medications": List[str]
            }
        
        Returns:
            Structured SOAP note with metadata
        """
        input_text = input_data.get("input_text", "")
        patient_context = input_data.get("patient_context", {})
        existing_meds = input_data.get("existing_medications", [])
        
        # In production: Call LLM with structured output
        # For MVP: Return structured template
        
        if not self.llm:
            # Simulate LLM processing
            return self._simulate_processing(input_text, patient_context, existing_meds)
        
        # Production implementation with LLM
        prompt = ChatPromptTemplate.from_messages([
            SystemMessage(content=self.SYSTEM_PROMPT),
            HumanMessage(content=f"""
Patient Context: {json.dumps(patient_context, ensure_ascii=False)}
Existing Medications: {', '.join(existing_meds)}

Clinical Input: {input_text}

Generate structured SOAP note in Arabic with ICD codes and drug alerts.
""")
        ])
        
        # response = await self.llm.ainvoke(prompt)
        # return json.loads(response.content)
        
        return self._simulate_processing(input_text, patient_context, existing_meds)
    
    def _simulate_processing(
        self, 
        input_text: str, 
        patient_context: Dict,
        existing_meds: List[str]
    ) -> Dict[str, Any]:
        """Simulate AI processing for MVP (replace with actual LLM)"""
        
        # Simple keyword-based extraction for MVP
        text_lower = input_text.lower()
        
        # Determine chief complaint
        chief_complaint = "غير محدد"
        if any(kw in text_lower for kw in ["chest pain", "chest", "صدر", "ألم صدري"]):
            chief_complaint = "ألم صدري (Chest Pain)"
            icd_codes = [
                {"code": "R07.9", "description": "Chest pain, unspecified", "confidence": 0.75},
                {"code": "I21.9", "description": "Acute myocardial infarction", "confidence": 0.60}
            ]
        elif any(kw in text_lower for kw in ["fever", "حمى", "سخونة"]):
            chief_complaint = "حمى (Fever)"
            icd_codes = [
                {"code": "R50.9", "description": "Fever, unspecified", "confidence": 0.85}
            ]
        elif any(kw in text_lower for kw in ["cough", "سعال"]):
            chief_complaint = "سعال (Cough)"
            icd_codes = [
                {"code": "R05", "description": "Cough", "confidence": 0.80},
                {"code": "J18.9", "description": "Pneumonia", "confidence": 0.55}
            ]
        else:
            icd_codes = [
                {"code": "Z71.9", "description": "Other specified counseling", "confidence": 0.50}
            ]
        
        # Check drug interactions
        drug_alerts = self._check_drug_interactions(existing_meds, input_text)
        
        return {
            "subjective": f"المريض يشتكي من {chief_complaint}. \nالتاريخ المرضي: يذكر المريض بداية الأعراض. \n(The patient complains of {chief_complaint})",
            "objective": "الفحص البدني: ضغط الدم، معدل النبض، درجة الحرارة ضمن الحدود. \n(Physical examination: vitals within normal limits)",
            "assessment": f"الانطباع السريري: {chief_complaint} - يتطلب متابعة. \n(Clinical impression: {chief_complaint} - requires follow-up)",
            "plan": "1. إجراء الفحوصات المخبرية اللازمة\n2. متابعة الحالة\n3. مراجعة بعد 3 أيام\n(1. Order necessary labs\n2. Monitor condition\n3. Follow-up in 3 days)",
            "icd_codes": icd_codes,
            "drug_alerts": drug_alerts,
            "follow_up": ["متابعة بعد 3 أيام", "إعادة فحص إذا تفاقمت الأعراض"],
            "confidence_score": 0.82,
            "processing_time_ms": 2500,
            "input_language": "ar" if any(ord(c) > 127 for c in input_text) else "en",
            "generated_at": datetime.utcnow().isoformat()
        }
    
    def _check_drug_interactions(
        self, 
        existing_meds: List[str], 
        input_text: str
    ) -> List[Dict[str, str]]:
        """Check for drug interactions (simplified for MVP)"""
        alerts = []
        
        # Common interaction pairs
        interactions = [
            ("warfarin", "aspirin", "high", "Increased bleeding risk"),
            ("metformin", "contrast", "medium", "Risk of lactic acidosis"),
            ("ace inhibitor", "spironolactone", "high", "Risk of hyperkalemia"),
        ]
        
        text_lower = input_text.lower()
        existing_lower = [m.lower() for m in existing_meds]
        
        for drug1, drug2, severity, description in interactions:
            if (drug1 in text_lower or drug1 in existing_lower) and \
               (drug2 in text_lower or drug2 in existing_lower):
                alerts.append({
                    "drug1": drug1,
                    "drug2": drug2,
                    "severity": severity,
                    "description": description,
                    "reference": "BNF/MIMS"
                })
        
        return alerts
    
    def validate_note(self, note: Dict[str, Any]) -> Dict[str, Any]:
        """
        Validate generated note meets quality standards
        
        Returns validation result with warnings if any
        """
        warnings = []
        
        # Check required fields
        required_fields = ["subjective", "objective", "assessment", "plan"]
        for field in required_fields:
            if not note.get(field) or len(note[field]) < 10:
                warnings.append(f"{field} appears incomplete")
        
        # Check confidence score
        confidence = note.get("confidence_score", 0)
        if confidence < 0.70:
            warnings.append(f"Low confidence score ({confidence:.0%}) - requires careful review")
        
        # Check ICD codes
        icd_codes = note.get("icd_codes", [])
        if not icd_codes:
            warnings.append("No ICD codes suggested")
        elif any(c.get("confidence", 0) < 0.70 for c in icd_codes):
            warnings.append("Some ICD codes have low confidence")
        
        return {
            "valid": len(warnings) == 0,
            "warnings": warnings,
            "requires_review": len(warnings) > 0 or confidence < 0.85
        }


# Singleton instance
clinical_note_agent = ClinicalNoteAgent()
