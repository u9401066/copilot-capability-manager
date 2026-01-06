/**
 * CapabilityService - Capability（工作流程）管理
 * 
 * 負責讀寫 .github/prompts/ 目錄下的 Prompt Files
 */

import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs/promises';
import * as yaml from 'yaml';
import { Capability, CapabilityStep, PromptFrontmatter } from '../types';
import { SkillService } from './SkillService';

export class CapabilityService {
    private promptsDir: string;
    private capabilitiesDir: string;
    private workspaceRoot: string;
    private skillService: SkillService;

    constructor(workspaceRoot: string, skillService: SkillService) {
        this.workspaceRoot = workspaceRoot;
        this.skillService = skillService;
        
        // 從設定讀取路徑
        const config = vscode.workspace.getConfiguration('ccm');
        const promptsPath = config.get<string>('promptsPath') || '.github/prompts';
        this.promptsDir = path.join(workspaceRoot, promptsPath);
        this.capabilitiesDir = path.join(workspaceRoot, '.claude/capabilities');
    }

    /**
     * 列出所有 Capabilities
     */
    async listCapabilities(): Promise<Capability[]> {
        const capabilities: Capability[] = [];
        
        // 1. 從 .claude/capabilities 讀取 (新架構)
        try {
            await this.ensureDirectory(this.capabilitiesDir);
            const dirs = await fs.readdir(this.capabilitiesDir, { withFileTypes: true });
            
            for (const dir of dirs) {
                if (dir.isDirectory() && !dir.name.startsWith('_')) {
                    const graphPath = path.join(this.capabilitiesDir, dir.name, 'graph.yaml');
                    if (await this.fileExists(graphPath)) {
                        try {
                            const cap = await this.loadCapabilityFromYaml(graphPath, dir.name);
                            if (cap) capabilities.push(cap);
                        } catch (err) {
                            // 忽略載入失敗
                        }
                    }
                }
            }
        } catch (err) {
            // 忽略目錄讀取失敗
        }

        // 2. 從 .github/prompts 讀取 (舊架構/相容)
        try {
            await this.ensureDirectory(this.promptsDir);
            const files = await fs.readdir(this.promptsDir);
            
            for (const file of files) {
                if (file.startsWith('cp.') && file.endsWith('.prompt.md')) {
                    const id = file.substring(3, file.length - 10);
                    // 如果已經從 YAML 載入過，跳過
                    if (capabilities.some(c => c.id === id)) continue;

                    const filePath = path.join(this.promptsDir, file);
                    try {
                        const capability = await this.loadCapability(filePath);
                        if (capability) {
                            capabilities.push(capability);
                        }
                    } catch (err) {
                        // 忽略載入失敗
                    }
                }
            }
        } catch (err) {
            // 忽略目錄讀取失敗
        }
        
        return capabilities;
    }

    /**
     * 從 YAML 載入 Capability
     */
    private async loadCapabilityFromYaml(filePath: string, id: string): Promise<Capability | null> {
        const content = await fs.readFile(filePath, 'utf-8');
        const data = yaml.parse(content);
        
        // 過濾出有 skill_id 的節點 (排除 control.start, control.end 等)
        const skillNodes = (data.nodes || []).filter((node: any) => 
            node.skill_id || (node.type === 'skill')
        );
        
        return {
            id: id,
            name: data.name || id,
            description: data.description || '',
            steps: skillNodes.map((node: any, index: number) => ({
                id: node.id,
                order: index + 1,
                skillId: node.skill_id || node.id,
                title: node.id,
                type: node.type === 'skill' ? 'skill' : 'branch'
            })),
            filePath: filePath
        };
    }

    /**
     * 取得單一 Capability
     */
    async getCapability(id: string): Promise<Capability | null> {
        // 1. 優先從 YAML 載入
        const yamlPath = path.join(this.capabilitiesDir, id, 'graph.yaml');
        if (await this.fileExists(yamlPath)) {
            return this.loadCapabilityFromYaml(yamlPath, id);
        }

        // 2. 從 Prompt File 載入
        const filePath = path.join(this.promptsDir, `cp.${id}.prompt.md`);
        if (await this.fileExists(filePath)) {
            return this.loadCapability(filePath);
        }
        return null;
    }

    /**
     * 建立新 Capability
     */
    async createCapability(capability: Capability): Promise<void> {
        await this.ensureDirectory(this.capabilitiesDir);
        
        // 1. 儲存為 YAML (新架構)
        const yamlContent = this.generateYamlContent(capability);
        const capDir = path.join(this.capabilitiesDir, capability.id);
        await this.ensureDirectory(capDir);
        await fs.writeFile(path.join(capDir, 'graph.yaml'), yamlContent, 'utf-8');

        // 2. 儲存為 Prompt File (相容舊架構)
        await this.ensureDirectory(this.promptsDir);
        const content = await this.generatePromptContent(capability);
        const filePath = path.join(this.promptsDir, `cp.${capability.id}.prompt.md`);
        await fs.writeFile(filePath, content, 'utf-8');
    }

    /**
     * 更新 Capability
     */
    async updateCapability(id: string, capability: Capability): Promise<void> {
        // 1. 更新 YAML
        const yamlContent = this.generateYamlContent(capability);
        const capDir = path.join(this.capabilitiesDir, id);
        await this.ensureDirectory(capDir);
        await fs.writeFile(path.join(capDir, 'graph.yaml'), yamlContent, 'utf-8');

        // 2. 更新 Prompt File
        const content = await this.generatePromptContent(capability);
        const filePath = path.join(this.promptsDir, `cp.${id}.prompt.md`);
        await fs.writeFile(filePath, content, 'utf-8');
    }

    /**
     * 生成 YAML 內容
     */
    private generateYamlContent(capability: Capability): string {
        const nodes = capability.steps.map((step, index) => {
            const nodeId = step.id || `step-${index + 1}`;
            const node: any = {
                id: nodeId,
                type: step.type || 'skill',
                skill_id: step.skillId,
                name: step.name || step.title || step.skillId,
                description: step.description || step.output || ''
            };

            if (step.type === 'loop' && (step as any).loop) {
                node.loop = (step as any).loop;
            }

            return node;
        });

        const edges: any[] = [];
        
        // 如果有明確的 edges，使用它們
        if (capability.edges && capability.edges.length > 0) {
            capability.edges.forEach(edge => {
                edges.push({
                    source: edge.from,
                    target: edge.to,
                    label: edge.label,
                    type: 'sequence'
                });
            });
        } else {
            // 否則建立線性序列，並處理分支
            capability.steps.forEach((step, index) => {
                const nodeId = step.id || `step-${index + 1}`;
                
                // 處理分支
                if (step.type === 'branch' && (step as any).branches) {
                    (step as any).branches.forEach((branch: any) => {
                        const targetId = `step-${parseInt(branch.targetStep) + 1}`;
                        edges.push({
                            source: nodeId,
                            target: targetId,
                            label: branch.condition,
                            type: 'branch'
                        });
                    });
                }
                
                // 預設下一個步驟 (如果是最後一個則不加)
                if (index < capability.steps.length - 1) {
                    const nextId = capability.steps[index + 1].id || `step-${index + 2}`;
                    // 檢查是否已經有從此節點出發的邊 (避免重複)
                    if (!edges.find(e => e.source === nodeId && e.target === nextId)) {
                        edges.push({
                            source: nodeId,
                            target: nextId,
                            type: 'sequence'
                        });
                    }
                }
            });
        }

        const data = {
            id: capability.id,
            name: capability.name,
            description: capability.description,
            version: '1.0.0',
            nodes,
            edges
        };

        return yaml.stringify(data);
    }

    /**
     * 刪除 Capability
     */
    async deleteCapability(id: string): Promise<void> {
        // 1. 刪除 YAML 目錄
        const yamlDir = path.join(this.capabilitiesDir, id);
        if (await this.fileExists(yamlDir)) {
            await fs.rm(yamlDir, { recursive: true, force: true });
        }

        // 2. 刪除 Prompt File
        const filePath = path.join(this.promptsDir, `cp.${id}.prompt.md`);
        if (await this.fileExists(filePath)) {
            await fs.unlink(filePath);
        }
    }

    /**
     * 生成 Prompt File 內容
     */
    async generatePromptContent(capability: Capability): Promise<string> {
        const emoji = capability.emoji || '�';
        let content = `---
description: "${emoji} ${capability.name} - ${capability.description || ''}"
---

# ${capability.name}

`;
        // 前置說明
        if (capability.description) {
            content += `> ${capability.description}\n\n`;
        }

        content += `請依序執行以下步驟：\n\n`;

        for (const step of capability.steps) {
            const skill = await this.skillService.getSkill(step.skillId);
            const stepTitle = step.title || skill?.name || step.skillId;
            
            content += `## 🔧 Step ${step.order}: ${stepTitle} \`${step.skillId}\`

📖 技能參考: \`.claude/skills/${step.skillId}/SKILL.md\`

`;
            
            // 任務清單
            if (step.tasks && step.tasks.length > 0) {
                content += `**任務：**\n`;
                for (const task of step.tasks) {
                    content += `- ${task}\n`;
                }
                content += '\n';
            }
            
            // 預期輸出
            if (step.output) {
                content += `**輸出：** ${step.output}\n\n`;
            }

            // 完成條件
            if (step.completionCriteria && step.completionCriteria.length > 0) {
                content += `**✅ 完成條件：**\n`;
                for (const criteria of step.completionCriteria) {
                    content += `- [ ] ${criteria}\n`;
                }
                content += '\n';
            }
            
            content += `---\n\n`;
        }

        // 添加完成檢查清單
        content += `## 📋 完成檢查\n\n`;
        for (const step of capability.steps) {
            const stepTitle = step.title || step.skillId;
            content += `- [ ] Step ${step.order}: ${stepTitle} 完成\n`;
        }

        return content;
    }

    /**
     * 載入 Capability 從 Prompt File
     * 注意：這是反向解析，可能無法完全還原所有資訊
     */
    private async loadCapability(filePath: string): Promise<Capability | null> {
        const content = await fs.readFile(filePath, 'utf-8');
        const fileName = path.basename(filePath);
        
        // 解析 ID：cp.{id}.prompt.md
        const idMatch = fileName.match(/^cp\.(.+)\.prompt\.md$/);
        if (!idMatch) {
            return null;
        }
        const id = idMatch[1];
        
        // 解析 frontmatter
        const fmRegex = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/;
        const match = content.match(fmRegex);
        
        let description = '';
        let name = id;
        let emoji = '🔗';
        
        if (match) {
            try {
                const frontmatter = match[1];
                const descMatch = frontmatter.match(/description:\s*"(.+)"/);
                if (descMatch) {
                    const fullDesc = descMatch[1];
                    // 解析 "emoji 名稱 - 描述" 格式
                    const parts = fullDesc.match(/^(.+?)\s+(.+?)\s+-\s+(.+)$/);
                    if (parts) {
                        emoji = parts[1];
                        name = parts[2];
                        description = parts[3];
                    } else {
                        description = fullDesc;
                    }
                }
            } catch (err) {
                // 忽略解析錯誤
            }
        }
        
        // 解析步驟（簡化版，只提取基本資訊）
        const steps: CapabilityStep[] = [];
        const stepRegex = /## Step (\d+): (.+?) `(.+?)`/g;
        let stepMatch;
        
        while ((stepMatch = stepRegex.exec(content)) !== null) {
            steps.push({
                order: parseInt(stepMatch[1], 10),
                skillId: stepMatch[3],
                title: stepMatch[2]
            });
        }
        
        return {
            id,
            name,
            description,
            emoji,
            steps,
            filePath
        };
    }

    /**
     * 確保目錄存在
     */
    private async ensureDirectory(dirPath: string): Promise<void> {
        try {
            await fs.access(dirPath);
        } catch {
            await fs.mkdir(dirPath, { recursive: true });
        }
    }

    /**
     * 檢查檔案是否存在
     */
    private async fileExists(filePath: string): Promise<boolean> {
        try {
            await fs.access(filePath);
            return true;
        } catch {
            return false;
        }
    }
}
