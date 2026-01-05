"""
Skill Sync Engine - 執行同步操作並提供事件回調

這個模組負責協調 SkillBankService 和 ProfileManager，
提供高階的同步操作和事件通知。
"""

from collections.abc import Callable
from dataclasses import dataclass
from enum import Enum
from pathlib import Path

from .profile import ProfileManager
from .service import SkillBankService, SyncResult


class SyncEventType(Enum):
    """同步事件類型"""
    SYNC_STARTED = "sync_started"
    SYNC_COMPLETED = "sync_completed"
    SKILL_ADDED = "skill_added"
    SKILL_REMOVED = "skill_removed"
    SYNC_ERROR = "sync_error"
    PROFILE_CHANGED = "profile_changed"


@dataclass
class SyncEvent:
    """同步事件"""
    event_type: SyncEventType
    data: dict


# 事件回調類型
SyncEventCallback = Callable[[SyncEvent], None]


class SkillSyncEngine:
    """
    Skill 同步引擎

    職責：
    1. 協調 Service 和 ProfileManager
    2. 提供高階同步 API
    3. 發送同步事件 (供 UI 更新)
    4. 處理同步衝突和錯誤
    """

    def __init__(self, workspace_root: Path):
        self.workspace_root = workspace_root
        self.service = SkillBankService(workspace_root)
        self.profile_manager = ProfileManager(workspace_root)
        self._callbacks: list[SyncEventCallback] = []

    # ─────────────────────────────────────────────────────────────────
    # 事件訂閱
    # ─────────────────────────────────────────────────────────────────

    def on_sync_event(self, callback: SyncEventCallback) -> None:
        """訂閱同步事件"""
        self._callbacks.append(callback)

    def _emit(self, event_type: SyncEventType, data: dict) -> None:
        """發送事件"""
        event = SyncEvent(event_type=event_type, data=data)
        for callback in self._callbacks:
            try:
                callback(event)
            except Exception:
                pass  # 不讓回調錯誤影響主流程

    # ─────────────────────────────────────────────────────────────────
    # 高階同步操作
    # ─────────────────────────────────────────────────────────────────

    def sync_profile(self, profile_id: str) -> SyncResult:
        """
        同步指定 Profile 的 Skills 到活躍區

        流程：
        1. 載入 Profile
        2. 解析所需 Skills
        3. 執行同步
        4. 更新活躍 Profile 狀態
        5. 發送事件
        """
        self._emit(SyncEventType.SYNC_STARTED, {'profile_id': profile_id})

        # 載入 Profile
        profile = self.profile_manager.get_profile(profile_id)
        if not profile:
            result = SyncResult(errors=[f"Profile not found: {profile_id}"])
            self._emit(SyncEventType.SYNC_ERROR, {'error': result.errors[0]})
            return result

        # 解析 Skills
        skills = self.profile_manager.resolve_skills_for_context(profile)

        # 執行同步
        result = self.service.sync_skills(skills, clear_others=True)

        # 更新活躍 Profile
        if not result.errors:
            self.profile_manager.set_active_profile(profile_id)
            self._emit(SyncEventType.PROFILE_CHANGED, {
                'profile_id': profile_id,
                'profile_name': profile.name
            })

        # 發送完成事件
        self._emit(SyncEventType.SYNC_COMPLETED, {
            'added': result.added,
            'removed': result.removed,
            'errors': result.errors
        })

        return result

    def sync_for_capability(
        self,
        capability_id: str,
        additional_skills: list[str] | None = None
    ) -> SyncResult:
        """
        根據 Capability 自動同步所需 Skills

        流程：
        1. 解析 Capability graph.yaml
        2. 收集所需 Skills
        3. 檢查當前 Profile 是否包含這些 Skills
        4. 執行同步 (只補足缺少的，不移除現有的)
        5. 發送事件
        """
        self._emit(SyncEventType.SYNC_STARTED, {'capability_id': capability_id})

        # 解析 Capability 所需 Skills
        result = self.service.sync_for_capability(capability_id)

        # 補充額外 Skills
        if additional_skills and not result.errors:
            current = set(self.service.get_active_skills())
            missing = set(additional_skills) - current
            if missing:
                extra_result = self.service.sync_skills(
                    list(current | missing),
                    clear_others=False
                )
                result.added.extend(extra_result.added)
                result.errors.extend(extra_result.errors)

        self._emit(SyncEventType.SYNC_COMPLETED, {
            'capability_id': capability_id,
            'added': result.added,
            'removed': result.removed
        })

        return result

    def quick_switch(self, profile_id: str) -> SyncResult:
        """
        快速切換 Profile (給 UI 使用)

        與 sync_profile 相同，但:
        - 如果目標和當前相同，跳過
        - 提供更友好的錯誤訊息
        """
        current = self.profile_manager.get_active_profile()
        if current and current.id == profile_id:
            return SyncResult(unchanged=self.service.get_active_skills())

        return self.sync_profile(profile_id)

    # ─────────────────────────────────────────────────────────────────
    # 狀態查詢
    # ─────────────────────────────────────────────────────────────────

    def get_status(self) -> dict:
        """
        取得當前同步狀態

        Returns:
            {
                'active_profile': Profile | None,
                'active_skills': list[str],
                'bank_skills_count': int,
                'profiles': list[Profile]
            }
        """
        return {
            'active_profile': self.profile_manager.get_active_profile(),
            'active_skills': self.service.get_active_skills(),
            'bank_skills_count': len(self.service.list_all_skills()),
            'profiles': self.profile_manager.list_profiles()
        }

    # ─────────────────────────────────────────────────────────────────
    # 初始化操作
    # ─────────────────────────────────────────────────────────────────

    def initialize_bank(self) -> tuple[int, list[str]]:
        """
        初始化 Skill Bank

        如果 Bank 是空的，將 .claude/skills/ 備份過去

        Returns:
            (backup_count, skill_ids)
        """
        existing = self.service.list_all_skills()
        if existing:
            return (0, [s.id for s in existing])

        # 首次使用，備份現有 Skills
        backed_up = self.service.backup_to_bank(overwrite=False)
        return (len(backed_up), backed_up)

    def reset_to_profile(self, profile_id: str = 'minimal') -> SyncResult:
        """
        重置活躍區到指定 Profile

        用於「清理」或「重新開始」
        """
        return self.sync_profile(profile_id)
