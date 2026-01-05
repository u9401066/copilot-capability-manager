"""
Skill Bank Service - 管理 Skills 的儲存與同步

核心概念：
- Skill Bank 是所有 Skills 的「總庫」，存放在 .ccm/skill-bank/
- .claude/skills/ 是「活躍區」，Copilot 只從這裡載入
- 根據當前 Capability 或 Profile，動態同步所需 Skills
"""

import json
import shutil
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

import yaml


@dataclass
class SkillMeta:
    """Skill 元數據"""
    id: str
    name: str
    description: str
    version: str = "1.0"
    domain: list[str] = field(default_factory=list)
    triggers: list[str] = field(default_factory=list)
    required_tools: list[str] = field(default_factory=list)


@dataclass
class SyncResult:
    """同步結果"""
    added: list[str] = field(default_factory=list)
    removed: list[str] = field(default_factory=list)
    unchanged: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    timestamp: str = field(default_factory=lambda: datetime.now().isoformat())


class SkillBankService:
    """
    Skill Bank 服務

    職責：
    1. 管理 Skills 總庫 (.ccm/skill-bank/)
    2. 同步 Skills 到活躍區 (.claude/skills/)
    3. 追蹤同步狀態
    """

    def __init__(self, workspace_root: Path):
        self.workspace_root = workspace_root
        self.bank_dir = workspace_root / ".ccm" / "skill-bank"
        self.active_dir = workspace_root / ".claude" / "skills"
        self.registry_file = self.bank_dir / "_registry.yaml"
        self.sync_log_file = workspace_root / ".ccm" / "sync-log.json"

        # 確保目錄存在
        self.bank_dir.mkdir(parents=True, exist_ok=True)
        self.active_dir.mkdir(parents=True, exist_ok=True)

    # ─────────────────────────────────────────────────────────────────
    # 讀取操作
    # ─────────────────────────────────────────────────────────────────

    def list_all_skills(self) -> list[SkillMeta]:
        """列出 Bank 中所有 Skills"""
        if not self.registry_file.exists():
            return self._scan_and_build_registry()

        with open(self.registry_file, encoding='utf-8') as f:
            registry = yaml.safe_load(f) or {}

        return [
            SkillMeta(
                id=skill_id,
                name=data.get('name', skill_id),
                description=data.get('description', ''),
                version=data.get('version', '1.0'),
                domain=data.get('domain', []),
                triggers=data.get('triggers', []),
                required_tools=data.get('required_tools', [])
            )
            for skill_id, data in registry.get('skills', {}).items()
        ]

    def get_active_skills(self) -> list[str]:
        """取得當前活躍的 Skills (在 .claude/skills/ 中的)"""
        if not self.active_dir.exists():
            return []

        return [
            d.name for d in self.active_dir.iterdir()
            if d.is_dir() and (d / "SKILL.md").exists()
        ]

    def get_skill_content(self, skill_id: str) -> str | None:
        """讀取 Skill 內容"""
        # 優先從 active 讀取
        active_path = self.active_dir / skill_id / "SKILL.md"
        if active_path.exists():
            return active_path.read_text(encoding='utf-8')

        # 從 bank 讀取
        bank_path = self.bank_dir / skill_id / "SKILL.md"
        if bank_path.exists():
            return bank_path.read_text(encoding='utf-8')

        return None

    # ─────────────────────────────────────────────────────────────────
    # 同步操作
    # ─────────────────────────────────────────────────────────────────

    def sync_skills(self, skill_ids: list[str], clear_others: bool = True) -> SyncResult:
        """
        同步指定 Skills 到活躍區

        Args:
            skill_ids: 要同步的 Skill ID 列表
            clear_others: 是否清除不在列表中的 Skills

        Returns:
            SyncResult: 同步結果
        """
        result = SyncResult()
        current_active = set(self.get_active_skills())
        target_skills = set(skill_ids)

        # 1. 移除不需要的 Skills
        if clear_others:
            to_remove = current_active - target_skills
            for skill_id in to_remove:
                try:
                    skill_dir = self.active_dir / skill_id
                    if skill_dir.exists():
                        shutil.rmtree(skill_dir)
                        result.removed.append(skill_id)
                except Exception as e:
                    result.errors.append(f"Failed to remove {skill_id}: {e}")

        # 2. 新增需要的 Skills
        to_add = target_skills - current_active
        for skill_id in to_add:
            try:
                source = self.bank_dir / skill_id
                target = self.active_dir / skill_id

                if not source.exists():
                    result.errors.append(f"Skill not found in bank: {skill_id}")
                    continue

                # 複製整個目錄
                if target.exists():
                    shutil.rmtree(target)
                shutil.copytree(source, target)
                result.added.append(skill_id)

            except Exception as e:
                result.errors.append(f"Failed to add {skill_id}: {e}")

        # 3. 記錄不變的
        result.unchanged = list(current_active & target_skills)

        # 4. 記錄同步日誌
        self._log_sync(result)

        return result

    def sync_for_capability(self, capability_id: str, graph_file: Path | None = None) -> SyncResult:
        """
        根據 Capability 自動同步所需 Skills

        Args:
            capability_id: Capability ID
            graph_file: graph.yaml 路徑 (可選)

        Returns:
            SyncResult: 同步結果
        """
        # 讀取 Capability 定義
        if graph_file is None:
            graph_file = self.workspace_root / ".claude" / "capabilities" / capability_id / "graph.yaml"

        if not graph_file.exists():
            return SyncResult(errors=[f"Capability graph not found: {graph_file}"])

        with open(graph_file, encoding='utf-8') as f:
            graph = yaml.safe_load(f) or {}

        # 收集所有節點需要的 Skills
        required_skills = set()
        for node in graph.get('nodes', []):
            skill_ref = node.get('skill_ref')
            if skill_ref:
                required_skills.add(skill_ref)

        # 同步
        return self.sync_skills(list(required_skills))

    # ─────────────────────────────────────────────────────────────────
    # 備份操作
    # ─────────────────────────────────────────────────────────────────

    def backup_to_bank(self, overwrite: bool = False) -> list[str]:
        """
        將 .claude/skills/ 備份到 Bank

        Args:
            overwrite: 是否覆蓋已存在的 Skills

        Returns:
            list[str]: 備份的 Skill IDs
        """
        backed_up = []

        for skill_dir in self.active_dir.iterdir():
            if not skill_dir.is_dir():
                continue

            skill_file = skill_dir / "SKILL.md"
            if not skill_file.exists():
                continue

            skill_id = skill_dir.name
            target_dir = self.bank_dir / skill_id

            # 檢查是否已存在
            if target_dir.exists() and not overwrite:
                continue

            # 複製到 Bank
            if target_dir.exists():
                shutil.rmtree(target_dir)
            shutil.copytree(skill_dir, target_dir)
            backed_up.append(skill_id)

        # 更新 registry
        if backed_up:
            self._scan_and_build_registry()

        return backed_up

    def reset_active(self, keep_core: list[str] | None = None) -> list[str]:
        """
        清空活躍區，可選保留核心 Skills

        Args:
            keep_core: 要保留的核心 Skill IDs

        Returns:
            list[str]: 被移除的 Skill IDs
        """
        keep_core = keep_core or []
        removed = []

        for skill_dir in self.active_dir.iterdir():
            if not skill_dir.is_dir():
                continue

            skill_id = skill_dir.name
            if skill_id in keep_core:
                continue

            try:
                shutil.rmtree(skill_dir)
                removed.append(skill_id)
            except Exception:
                pass

        return removed

    # ─────────────────────────────────────────────────────────────────
    # 內部方法
    # ─────────────────────────────────────────────────────────────────

    def _scan_and_build_registry(self) -> list[SkillMeta]:
        """掃描 Bank 並建立/更新 registry"""
        skills = {}

        for skill_dir in self.bank_dir.iterdir():
            if not skill_dir.is_dir() or skill_dir.name.startswith('_'):
                continue

            skill_file = skill_dir / "SKILL.md"
            if not skill_file.exists():
                continue

            # 解析 SKILL.md 的 frontmatter
            content = skill_file.read_text(encoding='utf-8')
            meta = self._parse_skill_frontmatter(content)
            meta['id'] = skill_dir.name

            # 如果有 contract.yaml，合併資訊
            contract_file = skill_dir / "contract.yaml"
            if contract_file.exists():
                with open(contract_file, encoding='utf-8') as f:
                    contract = yaml.safe_load(f) or {}
                meta.update({
                    'domain': contract.get('semantic_tags', {}).get('domain', []),
                    'triggers': contract.get('triggers', {}).get('keywords', {}).get('zh', []),
                    'required_tools': contract.get('requires', {}).get('tools', [])
                })

            skills[skill_dir.name] = meta

        # 寫入 registry
        registry = {
            'version': '1.0',
            'updated': datetime.now().isoformat(),
            'skills': skills
        }

        with open(self.registry_file, 'w', encoding='utf-8') as f:
            yaml.dump(registry, f, allow_unicode=True, default_flow_style=False)

        return [
            SkillMeta(
                id=sid,
                name=data.get('name', sid),
                description=data.get('description', ''),
                version=data.get('version', '1.0'),
                domain=data.get('domain', []),
                triggers=data.get('triggers', []),
                required_tools=data.get('required_tools', [])
            )
            for sid, data in skills.items()
        ]

    def _parse_skill_frontmatter(self, content: str) -> dict:
        """解析 SKILL.md 的 YAML frontmatter"""
        if not content.startswith('---'):
            return {}

        try:
            end_idx = content.index('---', 3)
            frontmatter = content[3:end_idx].strip()
            return yaml.safe_load(frontmatter) or {}
        except (ValueError, yaml.YAMLError):
            return {}

    def _log_sync(self, result: SyncResult) -> None:
        """記錄同步日誌"""
        log_file = self.sync_log_file

        # 讀取現有日誌
        logs = []
        if log_file.exists():
            try:
                with open(log_file, encoding='utf-8') as f:
                    logs = json.load(f)
            except (OSError, json.JSONDecodeError):
                logs = []

        # 新增記錄 (保留最近 100 筆)
        logs.append({
            'timestamp': result.timestamp,
            'added': result.added,
            'removed': result.removed,
            'unchanged': result.unchanged,
            'errors': result.errors
        })
        logs = logs[-100:]

        # 寫入
        log_file.parent.mkdir(parents=True, exist_ok=True)
        with open(log_file, 'w', encoding='utf-8') as f:
            json.dump(logs, f, indent=2, ensure_ascii=False)
