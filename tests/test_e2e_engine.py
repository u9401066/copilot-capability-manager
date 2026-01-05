import os
import sys
import json
from pathlib import Path
import shutil

# Add src to path
sys.path.append(str(Path(__file__).parent.parent))

from src.capability_engine.registry.skill_registry import SkillRegistry
from src.capability_engine.registry.capability_registry import CapabilityRegistry
from src.capability_engine.runtime.state_manager import StateManager
from src.capability_engine.runtime.transition_engine import TransitionEngine
from src.capability_engine.runtime.abstract_resolver import AbstractNodeResolver
from src.capability_engine.compiler.prompt_compiler import PromptCompiler
from src.capability_engine.runtime.checkpoint_manager import CheckpointManager
from src.capability_engine.application.use_cases.execute_capability import ExecuteCapabilityUseCase

def test_e2e_abstract_flow():
    # 1. Setup paths
    base_dir = Path(__file__).parent
    skills_dir = base_dir / "mock_skills"
    capabilities_dir = base_dir / "mock_capabilities"
    state_file = base_dir / "temp_state.json"
    agents_md = base_dir / "TEST_AGENTS.md"
    checkpoint_dir = base_dir / "temp_checkpoints"
    
    if state_file.exists():
        state_file.unlink()
    if agents_md.exists():
        agents_md.unlink()
    if checkpoint_dir.exists():
        shutil.rmtree(checkpoint_dir)

    # 2. Initialize components
    skill_registry = SkillRegistry(skills_dir)
    capability_registry = CapabilityRegistry(capabilities_dir)
    state_manager = StateManager(state_file)
    transition_engine = TransitionEngine(state_manager)
    abstract_resolver = AbstractNodeResolver(skill_registry)
    prompt_compiler = PromptCompiler(skill_registry)
    checkpoint_manager = CheckpointManager(checkpoint_dir)
    
    orchestrator = ExecuteCapabilityUseCase(
        skill_registry,
        capability_registry,
        state_manager,
        transition_engine,
        abstract_resolver,
        prompt_compiler,
        checkpoint_manager=checkpoint_manager,
        agents_md_path=str(agents_md)
    )

    print("\n--- Starting E2E Test: Abstract Flow with Checkpoints ---")
    
    # 3. Start Capability
    execution_id = "exec-123"
    inputs = {"query": "remimazolam"}
    orchestrator.start_capability("abstract-capability", execution_id, inputs)
    
    print(f"Current Node: {state_manager.current_node_id}")
    assert state_manager.current_node_id == "start"
    
    # Check Checkpoint
    checkpoint_path = Path(state_manager.state["checkpoint_path"])
    assert checkpoint_path.exists()
    checkpoint_data = json.loads(checkpoint_path.read_text())
    print(f"Checkpoint created: {checkpoint_path.name}")
    assert checkpoint_data["currentItem"] == "start"

    # 4. Move to next step (Abstract Node)
    print("\n--- Completing Start Node ---")
    orchestrator.complete_step({})
    
    print(f"Current Node: {state_manager.current_node_id}")
    assert state_manager.current_node_id == "find_papers"
    
    # Check Checkpoint Update
    checkpoint_data = json.loads(checkpoint_path.read_text())
    assert checkpoint_data["currentItem"] == "find_papers"
    assert "start" in checkpoint_data["completedItems"]

    # 5. Move to next step (End Node)
    print("\n--- Completing Abstract Node ---")
    orchestrator.complete_step({"pmids": ["123", "456"]})
    
    print(f"Current Node: {state_manager.current_node_id}")
    assert state_manager.current_node_id == "end"
    
    # Check Checkpoint Update
    checkpoint_data = json.loads(checkpoint_path.read_text())
    assert checkpoint_data["currentItem"] == "end"
    assert "find_papers" in checkpoint_data["completedItems"]

    # 6. Final completion
    print("\n--- Completing End Node ---")
    success = orchestrator.complete_step({})
    assert success is False
    
    # Check Final Checkpoint
    checkpoint_data = json.loads(checkpoint_path.read_text())
    assert checkpoint_data["status"] == "completed"
    assert "end" in checkpoint_data["completedItems"]

    print("\nE2E Test with Checkpoints Passed!")

if __name__ == "__main__":
    test_e2e_abstract_flow()
