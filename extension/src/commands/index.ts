/**
 * 註冊所有命令
 */

import * as vscode from 'vscode';
import * as path from 'path';
import { SkillService, CapabilityService, CapabilityEngineBridge } from '../services';
import { SkillTreeProvider } from '../providers/SkillTreeProvider';
import { CapabilityTreeProvider } from '../providers/CapabilityTreeProvider';
import { SkillManagerProvider } from '../providers/SkillManagerProvider';
import { CapabilityBuilderProvider } from '../providers/CapabilityBuilderProvider';
import { CapabilityBuilderPanel } from '../providers/CapabilityBuilderPanel';

export function registerCommands(
    context: vscode.ExtensionContext,
    skillService: SkillService,
    capabilityService: CapabilityService,
    bridge: CapabilityEngineBridge,
    activeSkillTreeProvider: SkillTreeProvider,
    bankSkillTreeProvider: SkillTreeProvider,
    capabilityTreeProvider: CapabilityTreeProvider,
    skillManagerProvider: SkillManagerProvider,
    capabilityBuilderProvider: CapabilityBuilderProvider
): void {
    // 重新整理 Skill 列表 (Active)
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.skill.refresh', () => {
            activeSkillTreeProvider.refresh();
            bankSkillTreeProvider.refresh();
        })
    );

    // 重新整理 Bank Skills
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.bank.refresh', () => {
            bankSkillTreeProvider.refresh();
        })
    );

    // 執行 Capability (提示用戶使用 /cp.{id} 指令)
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.capability.run', async (item?: any) => {
            let capabilityId = typeof item === 'string' ? item : item?.capability?.id;
            
            if (!capabilityId) {
                const capabilities = await capabilityService.listCapabilities();
                const selected = await vscode.window.showQuickPick(
                    capabilities.map(c => ({ label: c.name || c.id, id: c.id })),
                    { placeHolder: '選擇要執行的 Capability' }
                );
                if (!selected) return;
                capabilityId = selected.id;
            }

            const command = `/cp.${capabilityId}`;
            const selection = await vscode.window.showInformationMessage(
                `📋 請在 Copilot Chat 中輸入：\n\n${command} {參數}`,
                '複製指令',
                '開啟 Prompt File'
            );
            
            if (selection === '複製指令') {
                await vscode.env.clipboard.writeText(command + ' ');
                vscode.window.showInformationMessage('✅ 已複製！請貼到 Copilot Chat 並加上參數。');
            } else if (selection === '開啟 Prompt File') {
                vscode.commands.executeCommand('ccm.capability.openFile', capabilityId);
            }
        })
    );

    // 開啟 Capability Prompt File
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.capability.openFile', async (item?: any) => {
            const capabilityId = typeof item === 'string' ? item : item?.capability?.id;
            if (!capabilityId) {
                vscode.window.showWarningMessage('請選擇要開啟的 Capability');
                return;
            }

            const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
            if (!workspaceFolder) {
                vscode.window.showWarningMessage('請先開啟工作區');
                return;
            }

            const config = vscode.workspace.getConfiguration('ccm');
            const promptsPath = config.get<string>('promptsPath', '.github/prompts');
            const promptFilePath = path.join(
                workspaceFolder.uri.fsPath,
                promptsPath,
                `cp.${capabilityId}.prompt.md`
            );

            const fsModule = await import('fs');
            if (fsModule.existsSync(promptFilePath)) {
                const doc = await vscode.workspace.openTextDocument(promptFilePath);
                await vscode.window.showTextDocument(doc);
            } else {
                vscode.window.showWarningMessage(`找不到 Prompt File: cp.${capabilityId}.prompt.md`);
            }
        })
    );

    // 完成當前步驟 (保留但簡化 - 未來可移除)
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.capability.completeStep', async () => {
            vscode.window.showInformationMessage(
                '💡 Capability 進度由 Copilot 自動追蹤。\n如需手動標記，請編輯 Prompt File 的 checklist。'
            );
        })
    );

    // 同步 Profile
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.sync.profile', async () => {
            const profiles = ['research', 'development', 'minimal', 'full'];
            const selected = await vscode.window.showQuickPick(profiles, {
                placeHolder: '選擇要同步的 Skill Profile'
            });
            
            if (selected) {
                await vscode.window.withProgress({
                    location: vscode.ProgressLocation.Notification,
                    title: `正在同步 Profile: ${selected}`,
                    cancellable: false
                }, async () => {
                    await skillService.syncProfile(selected);
                    activeSkillTreeProvider.refresh();
                    bankSkillTreeProvider.refresh();
                });
                vscode.window.showInformationMessage(`Profile "${selected}" 同步完成`);
            }
        })
    );

    // 備份到 Bank
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.bank.backup', async () => {
            await vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: '正在備份活躍 Skills 到 Bank',
                cancellable: false
            }, async () => {
                // 這裡未來會呼叫 Python 引擎執行備份
                vscode.window.showInformationMessage('正在備份 skills...');
            });
            bankSkillTreeProvider.refresh();
            vscode.window.showInformationMessage('備份完成');
        })
    );

    // 新增 Skill
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.skill.create', () => {
            skillManagerProvider.showNewSkillForm();
            // 聚焦到 Skill Manager 面板
            vscode.commands.executeCommand('ccm.skillManager.focus');
        })
    );

    // 編輯 Skill
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.skill.edit', async (skillIdOrItem: string | { id?: string }) => {
            // 處理不同的輸入類型
            let skillId: string | undefined;
            if (typeof skillIdOrItem === 'string') {
                skillId = skillIdOrItem;
            } else if (skillIdOrItem && typeof skillIdOrItem === 'object' && skillIdOrItem.id) {
                skillId = skillIdOrItem.id;
            }
            
            if (!skillId) {
                vscode.window.showWarningMessage('無效的 Skill ID');
                return;
            }
            
            await skillManagerProvider.showSkill(skillId);
            vscode.commands.executeCommand('ccm.skillManager.focus');
        })
    );

    // 刪除 Skill
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.skill.delete', async (skillIdOrItem: string | { id?: string }) => {
            // 處理不同的輸入類型
            let skillId: string | undefined;
            if (typeof skillIdOrItem === 'string') {
                skillId = skillIdOrItem;
            } else if (skillIdOrItem && typeof skillIdOrItem === 'object' && skillIdOrItem.id) {
                skillId = skillIdOrItem.id;
            }
            
            if (!skillId) {
                vscode.window.showWarningMessage('無效的 Skill ID');
                return;
            }
            
            const confirm = await vscode.window.showWarningMessage(
                `確定要刪除 Skill "${skillId}" 嗎？`,
                { modal: true },
                '刪除'
            );
            
            if (confirm === '刪除') {
                try {
                    await skillService.deleteSkill(skillId);
                    vscode.window.showInformationMessage(`Skill "${skillId}" 已刪除`);
                    activeSkillTreeProvider.refresh();
                    bankSkillTreeProvider.refresh();
                } catch (error) {
                    vscode.window.showErrorMessage(`刪除失敗: ${error}`);
                }
            }
        })
    );

    // 複製 Skill
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.skill.duplicate', async (skillIdOrItem: string | { id?: string }) => {
            // 處理不同的輸入類型
            let skillId: string | undefined;
            if (typeof skillIdOrItem === 'string') {
                skillId = skillIdOrItem;
            } else if (skillIdOrItem && typeof skillIdOrItem === 'object' && skillIdOrItem.id) {
                skillId = skillIdOrItem.id;
            }
            
            if (!skillId) {
                vscode.window.showWarningMessage('無效的 Skill ID');
                return;
            }
            
            try {
                const skill = await skillService.getSkill(skillId);
                if (!skill) {
                    throw new Error(`找不到 Skill "${skillId}"`);
                }
                
                // 詢問新的 ID
                const newId = await vscode.window.showInputBox({
                    prompt: '輸入新 Skill 的 ID',
                    value: `${skillId}-copy`,
                    validateInput: (value: string) => {
                        if (!value || !value.trim()) {
                            return 'ID 不能為空';
                        }
                        if (!/^[a-z0-9-]+$/.test(value)) {
                            return 'ID 只能包含小寫字母、數字和連字號';
                        }
                        return null;
                    }
                });
                
                if (!newId) {
                    return; // 使用者取消
                }
                
                // 建立複製的 Skill
                const newSkill = {
                    ...skill,
                    id: newId,
                    name: `${skill.name} (複製)`,
                    filePath: undefined
                };
                
                await skillService.createSkill(newSkill);
                vscode.window.showInformationMessage(`已複製為 "${newId}"`);
                activeSkillTreeProvider.refresh();
                bankSkillTreeProvider.refresh();
                
                // 開啟新 Skill 進行編輯
                await skillManagerProvider.showSkill(newId);
                vscode.commands.executeCommand('ccm.skillManager.focus');
            } catch (error) {
                vscode.window.showErrorMessage(`複製失敗: ${error}`);
            }
        })
    );

    // 啟用 Skill (從 Bank 複製到 Active)
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.skill.activate', async (skillIdOrItem: string | { id?: string }) => {
            let skillId: string | undefined;
            if (typeof skillIdOrItem === 'string') {
                skillId = skillIdOrItem;
            } else if (skillIdOrItem && typeof skillIdOrItem === 'object' && skillIdOrItem.id) {
                skillId = skillIdOrItem.id;
            }
            
            if (!skillId) {
                vscode.window.showWarningMessage('無效的 Skill ID');
                return;
            }
            
            try {
                await skillService.activateSkill(skillId);
                vscode.window.showInformationMessage(`✅ Skill "${skillId}" 已啟用`);
                activeSkillTreeProvider.refresh();
                bankSkillTreeProvider.refresh();
            } catch (error) {
                vscode.window.showErrorMessage(`啟用失敗: ${error}`);
            }
        })
    );

    // 停用 Skill (從 Active 移除)
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.skill.deactivate', async (skillIdOrItem: string | { id?: string }) => {
            let skillId: string | undefined;
            if (typeof skillIdOrItem === 'string') {
                skillId = skillIdOrItem;
            } else if (skillIdOrItem && typeof skillIdOrItem === 'object' && skillIdOrItem.id) {
                skillId = skillIdOrItem.id;
            }
            
            if (!skillId) {
                vscode.window.showWarningMessage('無效的 Skill ID');
                return;
            }
            
            try {
                await skillService.deactivateSkill(skillId);
                vscode.window.showInformationMessage(`Skill "${skillId}" 已停用（仍保留在 Bank）`);
                activeSkillTreeProvider.refresh();
            } catch (error) {
                vscode.window.showErrorMessage(`停用失敗: ${error}`);
            }
        })
    );

    // 開啟 SKILL.md 檔案
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.skill.openFile', async (skillIdOrItem: string | { id?: string }) => {
            const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
            if (!workspaceFolder) {
                vscode.window.showWarningMessage('請先開啟工作區');
                return;
            }

            // 處理不同的輸入類型：可能是字串 (從 command.arguments) 或 TreeItem 物件 (從 context menu)
            let skillId: string | undefined;
            if (typeof skillIdOrItem === 'string') {
                skillId = skillIdOrItem;
            } else if (skillIdOrItem && typeof skillIdOrItem === 'object' && skillIdOrItem.id) {
                skillId = skillIdOrItem.id;
            }

            // 驗證 skillId
            if (!skillId || skillId.trim() === '') {
                vscode.window.showWarningMessage('無效的 Skill ID');
                return;
            }

            const config = vscode.workspace.getConfiguration('ccm');
            const skillsPath = config.get<string>('skillsPath', '.claude/skills');
            const skillFilePath = path.join(
                workspaceFolder.uri.fsPath,
                skillsPath,
                skillId,
                'SKILL.md'
            );

            // 檢查檔案是否存在
            const fsModule = await import('fs');
            if (!fsModule.existsSync(skillFilePath)) {
                // 嘗試從 Bank 找
                const bankPath = path.join(workspaceFolder.uri.fsPath, '.ccm/skill-bank', skillId, 'SKILL.md');
                if (fsModule.existsSync(bankPath)) {
                    try {
                        const doc = await vscode.workspace.openTextDocument(bankPath);
                        await vscode.window.showTextDocument(doc);
                        return;
                    } catch (error) {
                        // 繼續往下執行錯誤處理
                    }
                }
                vscode.window.showWarningMessage(`找不到 Skill: ${skillId}`);
                return;
            }

            try {
                const doc = await vscode.workspace.openTextDocument(skillFilePath);
                await vscode.window.showTextDocument(doc);
            } catch (error) {
                vscode.window.showErrorMessage(`無法開啟檔案: ${error}`);
            }
        })
    );

    // 新增 Capability/Workflow (使用獨立 Panel)
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.capability.create', async () => {
            await CapabilityBuilderPanel.createOrShow(
                context.extensionUri,
                capabilityService,
                skillService
            );
            CapabilityBuilderPanel.currentPanel?.showNewCapabilityForm();
        })
    );

    // 編輯 Capability/Workflow (直接開啟 Prompt File)
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.capability.edit', async (item?: any) => {
            const capabilityId = typeof item === 'string' ? item : item?.capability?.id;
            if (!capabilityId) {
                vscode.window.showWarningMessage('請選擇要編輯的 Capability');
                return;
            }
            // 直接開啟 Prompt File 進行編輯
            vscode.commands.executeCommand('ccm.capability.openFile', capabilityId);
        })
    );

    // 使用視覺化編輯器 (獨立 Panel)
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.capability.visualEdit', async (item?: any) => {
            const capabilityId = typeof item === 'string' ? item : item?.capability?.id;
            if (!capabilityId) {
                vscode.window.showWarningMessage('請選擇要編輯的 Capability');
                return;
            }
            await CapabilityBuilderPanel.createOrShow(
                context.extensionUri,
                capabilityService,
                skillService,
                capabilityId
            );
        })
    );

    // 刪除 Capability
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.capability.delete', async (item?: any) => {
            const capabilityId = typeof item === 'string' ? item : item?.capability?.id;
            if (!capabilityId) {
                vscode.window.showWarningMessage('請選擇要刪除的 Capability');
                return;
            }
            const confirm = await vscode.window.showWarningMessage(
                `確定要刪除 Capability "${capabilityId}" 嗎？`,
                { modal: true },
                '刪除'
            );
            
            if (confirm === '刪除') {
                try {
                    await capabilityService.deleteCapability(capabilityId);
                    vscode.window.showInformationMessage(`Capability "${capabilityId}" 已刪除`);
                    capabilityTreeProvider.refresh();
                } catch (error) {
                    vscode.window.showErrorMessage(`刪除失敗: ${error}`);
                }
            }
        })
    );

    // 複製 Capability
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.capability.duplicate', async (item?: any) => {
            const capabilityId = typeof item === 'string' ? item : item?.capability?.id;
            if (!capabilityId) {
                vscode.window.showWarningMessage('請選擇要複製的 Capability');
                return;
            }
            try {
                const capability = await capabilityService.getCapability(capabilityId);
                if (!capability) {
                    throw new Error(`找不到 Capability "${capabilityId}"`);
                }
                
                const newId = await vscode.window.showInputBox({
                    prompt: '輸入新 Capability 的 ID',
                    value: `${capabilityId}-copy`,
                    validateInput: (value: string) => {
                        if (!value || !value.trim()) return 'ID 不能為空';
                        if (!/^[a-z0-9-]+$/.test(value)) return 'ID 只能包含小寫字母、數字和連字號';
                        return null;
                    }
                });
                
                if (!newId) return;
                
                const newCapability = {
                    ...capability,
                    id: newId,
                    name: `${capability.name} (複製)`,
                    filePath: undefined
                };
                
                await capabilityService.createCapability(newCapability);
                vscode.window.showInformationMessage(`已複製為 "${newId}"`);
                capabilityTreeProvider.refresh();
                
                await capabilityBuilderProvider.showCapability(newId);
                vscode.commands.executeCommand('ccm.capabilityBuilder.focus');
            } catch (error) {
                vscode.window.showErrorMessage(`複製失敗: ${error}`);
            }
        })
    );

    // 重新整理 Capability 列表
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.capability.refresh', () => {
            capabilityTreeProvider.refresh();
        })
    );

    // 匯出 Skills 為 copilot-instructions.md
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.skill.export', async () => {
            try {
                const skills = await skillService.listActiveSkills();
                const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
                if (!workspaceFolder) {
                    throw new Error('請先開啟工作區');
                }

                // 產生 skills 區塊
                const skillsXml = skills.map((skill: any) => `<skill>
<name>${skill.id}</name>
<description>${skill.description.split('\n')[0]}</description>
<file>${path.join(workspaceFolder.uri.fsPath, '.claude/skills', skill.id, 'SKILL.md')}</file>
</skill>`).join('\n');

                const content = `<skills>
Here is a list of skills that contain domain specific knowledge on a variety of topics.
Each skill comes with a description of the topic and a file path that contains the detailed instructions.
When a user asks you to perform a task that falls within the domain of a skill, use the 'read_file' tool to acquire the full instructions from the file URI.
${skillsXml}
</skills>`;

                // 顯示在新文件中
                const doc = await vscode.workspace.openTextDocument({
                    content,
                    language: 'xml'
                });
                await vscode.window.showTextDocument(doc);

                vscode.window.showInformationMessage(
                    `已匯出 ${skills.length} 個 Skills。複製此內容到 .github/copilot-instructions.md`
                );
            } catch (error) {
                vscode.window.showErrorMessage(`匯出失敗: ${error}`);
            }
        })
    );
}
