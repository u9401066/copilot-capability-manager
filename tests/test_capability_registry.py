import sys
from pathlib import Path

# Add src to path
sys.path.append(str(Path(__file__).parent.parent / "src"))

from capability_engine.registry.capability_registry import CapabilityRegistry

def test_capability_registry():
    caps_root = Path(__file__).parent / "mock_capabilities"
    registry = CapabilityRegistry(caps_root)
    
    caps = registry.list_capabilities()
    print(f"Total capabilities: {len(caps)}")
    
    test_cap = registry.get_capability("test-capability")
    if test_cap:
        print(f"Found capability: {test_cap.id}")
        print(f"Name: {test_cap.name}")
        print(f"Nodes: {test_cap.node_count}")
        print(f"Edges: {test_cap.edge_count}")
        
        # Check nodes
        for node in test_cap.nodes():
            print(f"  Node: {node.id} ({node.type.value})")
    else:
        print("Test capability not found!")
        sys.exit(1)

if __name__ == "__main__":
    test_capability_registry()
