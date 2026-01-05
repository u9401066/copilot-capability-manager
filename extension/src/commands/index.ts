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
    // 重新整理 Skill 列表
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.skill.refresh', () => {
            activeSkillTreeProvider.refresh();
            bankSkillTreeProvider.refresh();
        })
    );

    // ... (中間省略)

    // 執行 Capability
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

            const executionId = `exec-${Date.now()}`;
            const result = await bridge.startCapability(capabilityId, executionId);
            
            if (result.success) {
                vscode.window.showInformationMessage(`🚀 Capability "${capabilityId}" 已啟動！請查看 AGENTS.md 並與 Copilot 互動。`);
                context.globalState.update('ccm.currentExecutionId', executionId);
            } else {
                vscode.window.showErrorMessage(`啟動失敗: ${result.error}`);
            }
        })
    );

    // 完成當前步驟
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.capability.completeStep', async () => {
            const executionId = context.globalState.get<string>('ccm.currentExecutionId');
            if (!executionId) {
                vscode.window.showErrorMessage('目前沒有正在執行的 Capability');
                return;
            }

            const result = await bridge.completeStep(executionId);
            if (result.success) {
                if (result.status === 'completed') {
                    vscode.window.showInformationMessage('✅ Capability 執行完成！');
                    context.globalState.update('ccm.currentExecutionId', undefined);
                } else {
                    vscode.window.showInformationMessage('➡️ 步驟已完成，下一個步驟已準備好。請查看 AGENTS.md。');
                }
            } else {
                vscode.window.showErrorMessage(`完成步驟失敗: ${result.error}`);
            }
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
        vscode.commands.registerCommand('ccm.skill.edit', async (skillId: string) => {
            await skillManagerProvider.showSkill(skillId);
            vscode.commands.executeCommand('ccm.skillManager.focus');
        })
    );

    // 刪除 Skill
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.skill.delete', async (skillId: string) => {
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
        vscode.commands.registerCommand('ccm.skill.duplicate', async (skillId: string) => {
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

    // 開啟 SKILL.md 檔案
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.skill.openFile', async (skillId: string) => {
            const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
            if (!workspaceFolder) {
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

            try {
                const doc = await vscode.workspace.openTextDocument(skillFilePath);
                await vscode.window.showTextDocument(doc);
            } catch (error) {
                vscode.window.showErrorMessage(`無法開啟檔案: ${error}`);
            }
        })
    );

    // 新增 Capability/Workflow
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.capability.create', () => {
            capabilityBuilderProvider.showNewCapabilityForm();
            vscode.commands.executeCommand('ccm.capabilityBuilder.focus');
        })
    );

    // 編輯 Capability/Workflow
    context.subscriptions.push(
        vscode.commands.registerCommand('ccm.capability.edit', async (capabilityId: string) => {
            await capabilityBuilderProvider.showCapability(capabilityId);
            vscode.commands.executeCommand('ccm.capabilityBuilder.focus');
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
