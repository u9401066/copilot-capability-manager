import sys
from pathlib import Path

# Add src to path
sys.path.append(str(Path(__file__).parent.parent / "src"))

from capability_engine.registry.skill_registry import SkillRegistry

def test_skill_registry():
    skills_root = Path(__file__).parent / "mock_skills"
    registry = SkillRegistry(skills_root)
    
    skills = registry.list_skills()
    print(f"Total skills: {len(skills)}")
    
    test_skill = registry.get_skill("test-skill")
    if test_skill:
        print(f"Found skill: {test_skill.id}")
        print(f"Name: {test_skill.name}")
        if test_skill.contract:
            print(f"Tags: {test_skill.contract.semantic_tags}")
            print(f"Inputs: {test_skill.contract.inputs}")
    else:
        print("Test skill not found!")
        sys.exit(1)

    # Test search
    testing_skills = registry.find_by_capability("testing")
    print(f"Skills with 'testing' capability: {[s.id for s in testing_skills]}")
    
    if not testing_skills:
        print("Search failed!")
        sys.exit(1)

if __name__ == "__main__":
    test_skill_registry()
