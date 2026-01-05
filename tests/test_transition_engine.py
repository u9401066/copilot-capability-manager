import sys
from pathlib import Path

# Add src to path
sys.path.append(str(Path(__file__).parent.parent / "src"))

from capability_engine.registry.capability_registry import CapabilityRegistry
from capability_engine.runtime.state_manager import StateManager
from capability_engine.runtime.transition_engine import TransitionEngine

def test_transition_engine():
    root = Path(__file__).parent
    caps_root = root / "mock_capabilities"
    state_path = root / "test_branch_state.json"
    
    # Initialize registry
    cap_reg = CapabilityRegistry(caps_root)
    
    # Initialize state
    state_mgr = StateManager(state_path)
    state_mgr.state["execution_id"] = "test-branch-001"
    state_mgr.state["capability_id"] = "branch-capability"
    
    # Initialize engine
    engine = TransitionEngine(state_mgr)
    
    # Get capability
    cap = cap_reg.get_capability("branch-capability")
    if not cap:
        print("Capability not found!")
        sys.exit(1)
        
    # Test 1: Start -> check_input
    print("\n--- Test 1: Start to Branch ---")
    state_mgr.update_node("start")
    engine.transition_to_next(cap)
    print(f"Current node: {state_mgr.current_node_id}")
    assert state_mgr.current_node_id == "check_input"
    
    # Test 2: Branch -> read_pdf (input_type == 'pdf')
    print("\n--- Test 2: Branch to PDF ---")
    state_mgr.set_variable("input_type", "pdf")
    engine.transition_to_next(cap)
    print(f"Current node: {state_mgr.current_node_id}")
    assert state_mgr.current_node_id == "read_pdf"
    
    # Test 3: Reset and test Branch -> read_text (input_type == 'text')
    print("\n--- Test 3: Branch to Text ---")
    state_mgr.update_node("check_input")
    state_mgr.set_variable("input_type", "text")
    engine.transition_to_next(cap)
    print(f"Current node: {state_mgr.current_node_id}")
    assert state_mgr.current_node_id == "read_text"
    
    # Test 4: Final transition to end
    print("\n--- Test 4: To End ---")
    engine.transition_to_next(cap)
    print(f"Current node: {state_mgr.current_node_id}")
    assert state_mgr.current_node_id == "end"

    print("\nTransition tests passed!")

if __name__ == "__main__":
    test_transition_engine()
