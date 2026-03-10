"""
ClinicalMind AI - Supervisor Agent
Orchestrates specialist agents with HITL checkpoints
"""
from typing import Dict, Any, Optional, Literal
from datetime import datetime
from enum import Enum
import json

from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver


class AgentIntent(Enum):
    CLINICAL_NOTE = "clinical_note"
    LAB_SUMMARY = "lab_summary"
    HANDOVER = "handover"
    UNKNOWN = "unknown"


class SupervisorState(dict):
    """State management for the supervisor workflow"""
    input_text: str
    input_method: Literal["voice", "text", "structured"]
    user_id: str
    user_role: str
    patient_id: Optional[str]
    intent: Optional[str]
    selected_agent: Optional[str]
    agent_output: Optional[Dict]
    hitl_required: bool
    hitl_approved: Optional[bool]
    audit_log: Dict
    final_output: Optional[Dict]
    error: Optional[str]


class SupervisorAgent:
    """
    Supervisor Agent - Routes requests to appropriate specialist agents
    and enforces Human-in-the-Loop checkpoints
    """
    
    def __init__(self):
        self.checkpointer = MemorySaver()
        self.graph = self._build_graph()
    
    def _build_graph(self) -> StateGraph:
        """Build the LangGraph workflow"""
        
        workflow = StateGraph(SupervisorState)
        
        # Define nodes
        workflow.add_node("classify_intent", self._classify_intent)
        workflow.add_node("route_to_agent", self._route_to_agent)
        workflow.add_node("check_hitl", self._check_hitl)
        workflow.add_node("await_approval", self._await_approval)
        workflow.add_node("execute_write", self._execute_write)
        workflow.add_node("log_audit", self._log_audit)
        workflow.add_node("handle_error", self._handle_error)
        
        # Define edges
        workflow.set_entry_point("classify_intent")
        workflow.add_edge("classify_intent", "route_to_agent")
        workflow.add_edge("route_to_agent", "check_hitl")
        
        # Conditional edges based on HITL requirement
        workflow.add_conditional_edges(
            "check_hitl",
            self._hitl_decision,
            {
                "needs_approval": "await_approval",
                "no_approval_needed": "execute_write",
                "read_only": "log_audit"
            }
        )
        
        workflow.add_edge("await_approval", "execute_write")
        workflow.add_edge("execute_write", "log_audit")
        workflow.add_edge("log_audit", END)
        workflow.add_edge("handle_error", END)
        
        return workflow.compile(checkpointer=self.checkpointer)
    
    def _classify_intent(self, state: SupervisorState) -> SupervisorState:
        """Classify user intent to route to appropriate agent"""
        input_text = state.get("input_text", "").lower()
        
        # Simple intent classification (in production, use LLM)
        if any(kw in input_text for kw in ["soap", "note", "diagnosis", "تشخيص", "ملاحظة"]):
            intent = AgentIntent.CLINICAL_NOTE
        elif any(kw in input_text for kw in ["lab", "test", "result", "تحليل", "فحص"]):
            intent = AgentIntent.LAB_SUMMARY
        elif any(kw in input_text for kw in ["handover", "shift", "تسليم", "وردية"]):
            intent = AgentIntent.HANDOVER
        else:
            intent = AgentIntent.UNKNOWN
        
        state["intent"] = intent.value
        state["audit_log"] = {
            "action": "classify_intent",
            "intent": intent.value,
            "timestamp": datetime.utcnow().isoformat(),
            "user_id": state.get("user_id")
        }
        
        return state
    
    def _route_to_agent(self, state: SupervisorState) -> SupervisorState:
        """Route to the appropriate specialist agent"""
        intent = state.get("intent")
        
        agent_map = {
            AgentIntent.CLINICAL_NOTE.value: "clinical_note_agent",
            AgentIntent.LAB_SUMMARY.value: "lab_summary_agent",
            AgentIntent.HANDOVER.value: "handover_agent"
        }
        
        selected_agent = agent_map.get(intent, "unknown")
        state["selected_agent"] = selected_agent
        
        # In production, this would call the actual agent
        # For now, simulate agent processing
        state["agent_output"] = self._simulate_agent_processing(state)
        
        return state
    
    def _simulate_agent_processing(self, state: SupervisorState) -> Dict:
        """Simulate specialist agent processing (replace with actual agent calls)"""
        agent_type = state.get("selected_agent")
        
        if agent_type == "clinical_note_agent":
            return {
                "type": "clinical_note",
                "content": {
                    "subjective": "Patient reports chest pain...",
                    "objective": "Vitals: BP 140/90, HR 88...",
                    "assessment": "Possible ACS",
                    "plan": "ECG, troponins, cardiology consult"
                },
                "icd_codes": [
                    {"code": "I21.9", "description": "Acute myocardial infarction", "confidence": 0.85}
                ],
                "drug_alerts": [],
                "write_required": True
            }
        elif agent_type == "lab_summary_agent":
            return {
                "type": "lab_summary",
                "content": {
                    "critical": [{"test": "Troponin", "value": "2.5", "ref": "<0.04"}],
                    "abnormal": [{"test": "WBC", "value": "12,000", "ref": "4,000-11,000"}],
                    "normal": [{"test": "Hb", "value": "13.5", "ref": "12-16"}]
                },
                "write_required": False
            }
        elif agent_type == "handover_agent":
            return {
                "type": "handover",
                "content": {
                    "situation": "3 critical patients in ICU",
                    "background": "Post-operative cases",
                    "assessment": "Stable but require monitoring",
                    "recommendation": "Continue current management"
                },
                "write_required": True
            }
        
        return {"type": "unknown", "content": {}, "write_required": False}
    
    def _check_hitl(self, state: SupervisorState) -> SupervisorState:
        """Determine if HITL checkpoint is required"""
        agent_output = state.get("agent_output", {})
        user_role = state.get("user_role")
        
        # HITL rules from PRD Section 7
        hitl_scenarios = {
            "clinical_note_agent": True,  # All note saves require approval
            "lab_summary_agent": False,   # Read-only
            "handover_agent": user_role == "charge_nurse"  # Only charge nurses approve
        }
        
        agent_type = state.get("selected_agent")
        write_required = agent_output.get("write_required", False)
        
        state["hitl_required"] = hitl_scenarios.get(agent_type, False) and write_required
        
        return state
    
    def _hitl_decision(self, state: SupervisorState) -> str:
        """Determine next step based on HITL requirements"""
        if state.get("error"):
            return "error"
        
        if not state.get("hitl_required"):
            agent_output = state.get("agent_output", {})
            if agent_output.get("write_required"):
                return "no_approval_needed"
            return "read_only"
        
        if state.get("hitl_approved") is None:
            return "needs_approval"
        
        return "execute_write"
    
    def _await_approval(self, state: SupervisorState) -> SupervisorState:
        """HITL checkpoint - wait for human approval"""
        # In production: Send notification, wait for user action
        # This node would interrupt and resume when approved
        state["hitl_approved"] = False  # Placeholder
        state["final_output"] = {
            "status": "pending_approval",
            "preview": state.get("agent_output"),
            "message": "Waiting for physician approval"
        }
        return state
    
    def _execute_write(self, state: SupervisorState) -> SupervisorState:
        """Execute the write operation after approval"""
        # In production: Save to database
        state["final_output"] = {
            "status": "completed",
            "result": state.get("agent_output"),
            "approved_by": state.get("user_id"),
            "approved_at": datetime.utcnow().isoformat()
        }
        return state
    
    def _log_audit(self, state: SupervisorState) -> SupervisorState:
        """Log action to audit trail (PDPL compliant)"""
        audit_entry = {
            "timestamp": datetime.utcnow().isoformat(),
            "user_id": state.get("user_id"),
            "action": state.get("intent"),
            "agent": state.get("selected_agent"),
            "hitl_required": state.get("hitl_required"),
            "hitl_approved": state.get("hitl_approved"),
            "patient_id": state.get("patient_id")
        }
        
        # In production: Write to audit_logs table
        state["audit_log"].update(audit_entry)
        
        return state
    
    def _handle_error(self, state: SupervisorState) -> SupervisorState:
        """Handle errors gracefully"""
        state["final_output"] = {
            "status": "error",
            "error": state.get("error", "Unknown error")
        }
        return state
    
    async def process(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Main entry point for processing requests
        
        Args:
            input_data: {
                "input_text": str,
                "input_method": "voice" | "text" | "structured",
                "user_id": str,
                "user_role": str,
                "patient_id": Optional[str]
            }
        
        Returns:
            Processed result with HITL status
        """
        initial_state = SupervisorState(**input_data)
        
        try:
            # Run the graph
            result = await self.graph.ainvoke(
                initial_state,
                config={"configurable": {"thread_id": input_data.get("user_id", "default")}}
            )
            
            return result.get("final_output", {})
        except Exception as e:
            return {
                "status": "error",
                "error": str(e)
            }


# Singleton instance
supervisor_agent = SupervisorAgent()
