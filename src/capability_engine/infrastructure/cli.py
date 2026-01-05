"""
Infrastructure - CLI
基礎設施層 - 命令行介面
"""

import argparse
import json
from collections.abc import Callable
from pathlib import Path

from ..application.services.resolver import GraphValidatorService
from ..application.use_cases.execute_capability import ExecuteCapabilityUseCase
from ..compiler.prompt_compiler import PromptCompiler
from ..domain.entities.graph import CapabilityGraph
from ..registry.capability_registry import CapabilityRegistry
from ..registry.skill_registry import SkillRegistry
from ..runtime.abstract_resolver import AbstractNodeResolver
from ..runtime.checkpoint_manager import CheckpointManager
from ..runtime.state_manager import StateManager
from ..runtime.transition_engine import TransitionEngine


def setup_orchestrator(base_dir: Path) -> tuple[Callable[[str], ExecuteCapabilityUseCase], CapabilityRegistry]:
    skills_dir = base_dir / ".claude" / "skills"
    capabilities_dir = base_dir / ".claude" / "capabilities"
    state_dir = base_dir / ".ccm" / "state"
    checkpoint_dir = base_dir / "memory-bank" / "checkpoints"

    state_dir.mkdir(parents=True, exist_ok=True)

    skill_registry = SkillRegistry(skills_dir)
    capability_registry = CapabilityRegistry(capabilities_dir)

    # 這裡我們假設每個 execution 有自己的狀態檔案
    # 實際使用時可能需要根據 execution_id 動態建立 StateManager
    def get_orchestrator(execution_id: str) -> ExecuteCapabilityUseCase:
        state_file = state_dir / f"{execution_id}.json"
        state_manager = StateManager(state_file)
        transition_engine = TransitionEngine(state_manager)
        abstract_resolver = AbstractNodeResolver(skill_registry)
        prompt_compiler = PromptCompiler(skill_registry)
        checkpoint_manager = CheckpointManager(checkpoint_dir)

        return ExecuteCapabilityUseCase(
            skill_registry,
            capability_registry,
            state_manager,
            transition_engine,
            abstract_resolver,
            prompt_compiler,
            checkpoint_manager=checkpoint_manager
        )

    return get_orchestrator, capability_registry

def main() -> None:
    parser = argparse.ArgumentParser(description="CCM Capability Engine CLI")
    subparsers = parser.add_subparsers(dest="command")

    # Start command
    start_parser = subparsers.add_parser("start")
    start_parser.add_argument("capability_id", help="ID of the capability to start")
    start_parser.add_argument("execution_id", help="Unique ID for this execution")
    start_parser.add_argument("--inputs", default="{}", help="JSON string of inputs")

    # Complete command
    complete_parser = subparsers.add_parser("complete")
    complete_parser.add_argument("execution_id", help="ID of the execution")
    complete_parser.add_argument("--outputs", default="{}", help="JSON string of outputs")

    # Status command
    status_parser = subparsers.add_parser("status")
    status_parser.add_argument("execution_id", help="ID of the execution")

    # Validate command
    validate_parser = subparsers.add_parser("validate")
    validate_parser.add_argument("--capability_id", help="ID of the capability to validate")
    validate_parser.add_argument("--graph_json", help="JSON string of the graph")

    # Metrics command
    metrics_parser = subparsers.add_parser("metrics")
    metrics_parser.add_argument("--capability_id", help="ID of the capability to get metrics for")
    metrics_parser.add_argument("--graph_json", help="JSON string of the graph")

    # Mermaid command
    mermaid_parser = subparsers.add_parser("mermaid")
    mermaid_parser.add_argument("--capability_id", help="ID of the capability to get Mermaid for")
    mermaid_parser.add_argument("--graph_json", help="JSON string of the graph")

    args = parser.parse_args()

    base_dir = Path.cwd()
    get_orchestrator, capability_registry = setup_orchestrator(base_dir)

    def get_graph(args: argparse.Namespace) -> CapabilityGraph | None:
        if args.graph_json:
            return CapabilityGraph.from_dict(json.loads(args.graph_json))
        if args.capability_id:
            return capability_registry.get_capability(args.capability_id)
        return None

    if args.command == "start":
        inputs = json.loads(args.inputs)
        orchestrator = get_orchestrator(args.execution_id)
        orchestrator.start_capability(args.capability_id, args.execution_id, inputs)
        print(json.dumps({"success": True, "execution_id": args.execution_id, "status": "running"}))

    elif args.command == "complete":
        outputs = json.loads(args.outputs)
        orchestrator = get_orchestrator(args.execution_id)
        # 載入現有狀態
        if not orchestrator.state_manager.load():
            print(json.dumps({"success": False, "error": "Execution not found"}))
            return

        has_next = orchestrator.complete_step(outputs)
        status = "running" if has_next else "completed"
        print(json.dumps({"success": True, "execution_id": args.execution_id, "status": status}))

    elif args.command == "status":
        orchestrator = get_orchestrator(args.execution_id)
        if orchestrator.state_manager.load():
            print(json.dumps({"success": True, "state": orchestrator.state_manager.state}))
        else:
            print(json.dumps({"success": False, "error": "Execution not found"}))

    elif args.command == "validate":
        graph = get_graph(args)
        if not graph:
            print(json.dumps({"success": False, "error": "Capability not found or graph_json missing"}))
            return

        validator = GraphValidatorService()
        result = validator.validate(graph)
        print(json.dumps({"success": True, "valid": result["valid"], "errors": result["errors"]}))

    elif args.command == "metrics":
        graph = get_graph(args)
        if not graph:
            print(json.dumps({"success": False, "error": "Capability not found or graph_json missing"}))
            return

        metrics = graph.calculate_complexity()
        print(json.dumps({
            "success": True,
            "data": {
                "node_count": metrics.node_count,
                "edge_count": metrics.edge_count,
                "cyclomatic_complexity": metrics.cyclomatic_complexity,
                "max_depth": metrics.max_depth,
                "branch_factor": metrics.branch_factor,
                "max_iterations": metrics.max_iterations,
                "interaction_count": metrics.interaction_count,
                "parallel_branches": metrics.parallel_branches,
                "abstract_nodes": metrics.abstract_nodes,
            }
        }))

    elif args.command == "mermaid":
        graph = get_graph(args)
        if not graph:
            print(json.dumps({"success": False, "error": "Capability not found or graph_json missing"}))
            return

        print(json.dumps({"success": True, "data": graph.to_mermaid()}))

    else:
        parser.print_help()

if __name__ == "__main__":
    main()
