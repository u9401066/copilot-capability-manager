import sys
from pathlib import Path

# Add src to path
sys.path.append(str(Path(__file__).parent.parent / "src"))

from capability_engine.registry.skill_registry import SkillRegistry
from capability_engine.registry.capability_registry import CapabilityRegistry
from capability_engine.runtime.state_manager import StateManager
from capability_engine.compiler.prompt_compiler import PromptCompiler

def test_prompt_compiler():
    root = Path(__file__).parent
    skills_root = root / "mock_skills"
    caps_root = root / "mock_capabilities"
    state_path = root / "test_state.json"
    agents_md_path = root / "TEST_AGENTS.md"
    
    # Initialize registries
    skill_reg = SkillRegistry(skills_root)
    cap_reg = CapabilityRegistry(caps_root)
    
    # Initialize state
    state_mgr = StateManager(state_path)
    state_mgr.state["execution_id"] = "test-exec-001"
    state_mgr.state["capability_id"] = "test-capability"
    state_mgr.state["status"] = "running"
    state_mgr.set_variable("query", "AI in anesthesia")
    
    # Initialize compiler
    compiler = PromptCompiler(skill_reg)
    
    # Get capability
    cap = cap_reg.get_capability("test-capability")
    if not cap:
        print("Capability not found!")
        sys.exit(1)
        
    # Test compilation for 'start' node
    print("\n--- Compiling 'start' node ---")
    state_mgr.update_node("start")
    content = compiler.compile(cap, state_mgr)
    print(content)
    
    # Test compilation for 'step1' node (skill node)
    print("\n--- Compiling 'step1' node (skill) ---")
    state_mgr.update_node("step1")
    content = compiler.compile(cap, state_mgr)
    print(content)
    compiler.write_to_file(content, agents_md_path)
    
    if "Test Skill" in content and "AI in anesthesia" in content:
        print("\nCompilation successful!")
    else:
        print("\nCompilation failed or missing content!")
        sys.exit(1)

if __name__ == "__main__":
    test_prompt_compiler()
