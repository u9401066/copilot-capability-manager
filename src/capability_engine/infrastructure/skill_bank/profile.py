"""
Profile Manager - 管理 Skill Profiles

Profile 是預先定義的 Skills 組合,方便快速切換不同工作情境。
"""

from dataclasses import dataclass, field
from pathlib import Path

import yaml


@dataclass
class Profile:
    """Skill Profile 定義"""
    id: str
    name: str
    description: str
    skills: list[str]
    conditional: list[dict] = field(default_factory=list)
    tags: list[str] = field(default_factory=list)


class ProfileManager:
    """
    Profile 管理器

    職責:
    1. 管理預設和自訂 Profiles
    2. 解析 Profile 條件
    3. 追蹤當前活躍 Profile
    """

    # 內建 Profiles (不需要 yaml 檔案)
    BUILTIN_PROFILES = {
        'research': Profile(
            id='research',
            name='研究寫作',
            description='文獻檢索與論文寫作相關 Skills',
            skills=[
                'literature-search',
                'literature-filter',
                'pdf-reader',
                'note-writer',
                'report-formatter',
                'content-validator'
            ],
            conditional=[
                {'if': 'capability == "write-report"', 'add': ['report-generator']},
            ],
            tags=['academic', 'writing']
        ),
        'development': Profile(
            id='development',
            name='軟體開發',
            description='程式開發與維護相關 Skills',
            skills=[
                'code-reviewer',
                'test-generator',
                'code-refactor',
                'git-precommit',
                'readme-updater'
            ],
            conditional=[
                {'if': 'capability == "git-commit"', 'add': ['changelog-updater']},
            ],
            tags=['coding', 'git']
        ),
        'minimal': Profile(
            id='minimal',
            name='最小集',
            description='核心 Skills,適合一般對話',
            skills=['memory-updater'],
            tags=['core']
        ),
    }

    def __init__(self, workspace_root: Path):
        self.workspace_root = workspace_root
        self.profiles_dir = workspace_root / ".ccm" / "profiles"
        self.active_profile_file = workspace_root / ".ccm" / "active-profile.yaml"

        # 確保目錄存在
        self.profiles_dir.mkdir(parents=True, exist_ok=True)
        (self.profiles_dir / "custom").mkdir(exist_ok=True)

    def list_profiles(self) -> list[Profile]:
        """列出所有可用 Profiles (內建 + 自訂)"""
        profiles = list(self.BUILTIN_PROFILES.values())

        # 載入自訂 profiles
        for yaml_file in self.profiles_dir.glob("**/*.yaml"):
            if yaml_file.name == "active-profile.yaml":
                continue

            try:
                profile = self._load_profile_from_file(yaml_file)
                if profile:
                    profiles.append(profile)
            except Exception:
                continue

        return profiles

    def get_profile(self, profile_id: str) -> Profile | None:
        """取得指定 Profile"""
        # 先檢查內建
        if profile_id in self.BUILTIN_PROFILES:
            return self.BUILTIN_PROFILES[profile_id]

        # 檢查自訂
        yaml_file = self.profiles_dir / f"{profile_id}.yaml"
        if yaml_file.exists():
            return self._load_profile_from_file(yaml_file)

        yaml_file = self.profiles_dir / "custom" / f"{profile_id}.yaml"
        if yaml_file.exists():
            return self._load_profile_from_file(yaml_file)

        return None

    def get_active_profile(self) -> Profile | None:
        """取得當前活躍的 Profile"""
        if not self.active_profile_file.exists():
            return None

        try:
            with open(self.active_profile_file, encoding='utf-8') as f:
                data = yaml.safe_load(f) or {}

            profile_id = data.get('active')
            if profile_id:
                return self.get_profile(profile_id)
        except Exception:
            pass

        return None

    def set_active_profile(self, profile_id: str) -> bool:
        """設定活躍 Profile"""
        profile = self.get_profile(profile_id)
        if not profile:
            return False

        with open(self.active_profile_file, 'w', encoding='utf-8') as f:
            yaml.dump({
                'active': profile_id,
                'name': profile.name,
                'skills_count': len(profile.skills)
            }, f, allow_unicode=True)

        return True

    def resolve_skills_for_context(
        self,
        profile: Profile,
        capability_id: str | None = None,
        context: dict | None = None
    ) -> list[str]:
        """
        根據上下文解析 Profile 需要的所有 Skills

        Args:
            profile: Profile 定義
            capability_id: 當前 Capability ID
            context: 其他上下文 (用於條件判斷)

        Returns:
            list[str]: 完整的 Skill ID 列表
        """
        skills = list(profile.skills)

        # 處理條件性 Skills
        for cond in profile.conditional:
            condition = cond.get('if', '')
            add_skills = cond.get('add', [])

            if self._evaluate_condition(condition, capability_id, context):
                skills.extend(add_skills)

        # 去重並保持順序
        seen = set()
        unique_skills = []
        for skill in skills:
            if skill not in seen:
                seen.add(skill)
                unique_skills.append(skill)

        return unique_skills

    def create_custom_profile(self, profile: Profile, overwrite: bool = False) -> bool:
        """建立自訂 Profile"""
        yaml_file = self.profiles_dir / "custom" / f"{profile.id}.yaml"

        if yaml_file.exists() and not overwrite:
            return False

        data = {
            'id': profile.id,
            'name': profile.name,
            'description': profile.description,
            'skills': profile.skills,
            'conditional': profile.conditional,
            'tags': profile.tags
        }

        with open(yaml_file, 'w', encoding='utf-8') as f:
            yaml.dump(data, f, allow_unicode=True, default_flow_style=False)

        return True

    def _load_profile_from_file(self, yaml_file: Path) -> Profile | None:
        """從 YAML 檔案載入 Profile"""
        try:
            with open(yaml_file, encoding='utf-8') as f:
                data = yaml.safe_load(f) or {}

            return Profile(
                id=data.get('id', yaml_file.stem),
                name=data.get('name', yaml_file.stem),
                description=data.get('description', ''),
                skills=data.get('skills', []),
                conditional=data.get('conditional', []),
                tags=data.get('tags', [])
            )
        except Exception:
            return None

    def _evaluate_condition(
        self,
        condition: str,
        capability_id: str | None,
        context: dict | None
    ) -> bool:
        """
        評估條件表達式

        支援的條件:
        - capability == "xxx"
        - context.key == "value"
        """
        if not condition:
            return False

        # 簡單的字串匹配 (未來可擴展為更完整的表達式解析)
        if 'capability ==' in condition and capability_id:
            # 提取引號內的值
            import re
            match = re.search(r'capability\s*==\s*["\']([^"\']+)["\']', condition)
            if match:
                expected = match.group(1)
                return capability_id == expected

        if context and 'context.' in condition:
            import re
            match = re.search(r'context\.(\w+)\s*==\s*["\']([^"\']+)["\']', condition)
            if match:
                key, expected = match.groups()
                return context.get(key) == expected

        return False
