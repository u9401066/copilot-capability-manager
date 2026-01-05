import sys
from pathlib import Path

# Add src to path
sys.path.append(str(Path(__file__).parent.parent / "src"))

from capability_engine.registry.skill_registry import SkillRegistry
from capability_engine.registry.capability_registry import CapabilityRegistry
from capability_engine.runtime.abstract_resolver import AbstractNodeResolver

def test_abstract_resolver():
    root = Path(__file__).parent
    skills_root = root / "mock_skills"
    caps_root = root / "mock_capabilities"
    
    # Initialize registries
    skill_reg = SkillRegistry(skills_root)
    cap_reg = CapabilityRegistry(caps_root)
    
    # Initialize resolver
    resolver = AbstractNodeResolver(skill_reg)
    
    # Get capability
    cap = cap_reg.get_capability("abstract-capability")
    if not cap:
        print("Capability not found!")
        sys.exit(1)
        
    # Find abstract node
    abstract_node = cap.get_node("find_papers")
    if not abstract_node:
        print("Abstract node not found!")
        sys.exit(1)
        
    # Resolve
    print(f"\n--- Resolving abstract node: {abstract_node.id} ---")
    skill = resolver.resolve(abstract_node)
    
    if skill:
        print(f"Resolved to skill: {skill.id}")
        assert skill.id == "pubmed-search"
        print("Resolution successful!")
    else:
        print("Resolution failed!")
        sys.exit(1)

if __name__ == "__main__":
    test_abstract_resolver()
