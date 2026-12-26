# 从 Windows 上的真实问题开始参与开源

已提交 [PaperForge PR #11](https://github.com/Mylavamsikrishna123/paperforge/pull/11)，对应 [议题 #10](https://github.com/Mylavamsikrishna123/paperforge/issues/10)。本次提交只改了 ZIP 解码器和服务端测试。合并状态以 GitHub 为准。

## 这次修了什么

原版把含有 `Main.tex` 和 `main.tex` 的 ZIP 当作正常导入，返回 200。在常见的 Windows 文件系统上，第二次写入可能覆盖第一次。补丁在解码阶段比较规范化的完整相对路径，遇到重名就抛出 `ZipFormatError`，由原有接口返回 400。拒绝发生在清空或写入工作区之前。

| 检查 | 本机结果 |
| --- | --- |
| 原版加两项新测试 | 两项均失败，接口返回 200，解码器未抛出预期错误 |
| 补丁后 | 两项均通过。替换和合并导入都保留原文件，也没有留下排在重名条目前的文件 |
| 完整后端测试 | 提交前在 Node.js 和 Git 环境中运行 65 项，60 项通过，0 项失败，5 项因可选编译工具或样例缺失而跳过 |
| 生产构建 | 前后端通过。Vite 提示部分压缩后的文件较大 |
| 补丁复核 | 重新下载 Fork 提交 [b4eebd5](https://github.com/hunzi114/paperforge/commit/b4eebd5cbe5b9117ac21f48f872c8a92151b4614)，101 个文件与实测版本逐一比对一致 |
| 独立路径检查器 | 12 项测试通过，包括无 Git 环境下的清单校验 |

**需要维护者确认的取舍**　为使 ZIP 在各平台导入时结果一致，补丁在所有系统上拒绝大小写不同的同路径文件，也拒绝完全同名的重复条目。它用 JavaScript 的 `toLowerCase()` 比较，不覆盖所有文件系统别名。仓库里的 Git 路径检查和用户上传的 ZIP 检查是两条独立流程。

## 如何复核

[上游提交](https://github.com/Mylavamsikrishna123/paperforge/tree/4cc23e45b5cec9ac0edf10cd5de77e408bdf05ee) · [贡献说明](https://github.com/Mylavamsikrishna123/paperforge/blob/4cc23e45b5cec9ac0edf10cd5de77e408bdf05ee/CONTRIBUTING.md) · [早期验证记录](paperforge-PR.md)

在包含 `paperforge-10.patch` 的目录中运行下列命令，可创建独立的复核副本。只运行两项新测试需要 Git 和 Node.js 24。完整测试与构建另需 npm 和项目依赖。

```powershell
git clone https://github.com/Mylavamsikrishna123/paperforge.git paperforge-review
Set-Location paperforge-review
git switch -c fix/zip-case-collisions 4cc23e45b5cec9ac0edf10cd5de77e408bdf05ee
git apply --check ../paperforge-10.patch
git apply ../paperforge-10.patch
git diff --check
node --test --test-name-pattern="ZIP codec compares|ZIP import rejects" apps/server/test/server.test.ts
```

完整验证用 `npm ci --ignore-scripts`、`npm run build` 和 `npm test`。本次使用 Windows 和 Node.js 24.22.3，独立验证还使用了 .NET 创建的 ZIP。上游 CI 配置为 Ubuntu 和 Node.js 22。

### 接口实测

为避免编码器和解码器同时犯同一种错误，另外用 .NET 创建了两份 ZIP，向本地服务的 `POST /api/project/import-zip` 发出四次请求。每组开始时工作区都含有 `existing.tex`。

| 压缩包内容 | 默认替换 | 追加 `?mode=merge` |
| --- | --- | --- |
| `notes.txt`、`Main.tex`、`main.tex` | 400，原文件内容不变，无新文件 | 400，原文件内容不变，无新文件 |
| `one/Main.tex`、`two/main.tex` | 200，两个文件内容正确，原文件已替换 | 200，两个文件内容正确，原文件保留 |

把无冲突的 `notes.txt` 放在第一项，可以发现“先写入一部分再报错”的实现。成功组保留了同名但目录不同的情况，防止只比较文件名导致误拒绝。

## 哪些方向值得继续做

以下是 2026 年 12 月 26 日查询到的公开议题。优先选能在本机复现、可以用一个测试描述完成条件的任务。

| 方向 | 真实例子 | 可以先交付的内容 |
| --- | --- | --- |
| Windows 兼容与回归测试 | [PaperForge #10](https://github.com/Mylavamsikrishna123/paperforge/issues/10) | 本包里的补丁和两个测试。提交时只带这两个上游文件的改动 |
| 本地开发工具与持续集成 | [Nanocoder #2882](https://github.com/Nano-Collective/nanocoder/issues/2882) | 议题已有参与者表达认领意愿。适合帮忙复测 Windows 的用户目录和路径分隔符，避免重复开 PR |
| 桌面应用体验 | [Kando #1659](https://github.com/kando-menu/kando/issues/1659) | 为备份名加入可排序的本地时间，测试文件名不含冒号，并检查旧备份目录消失时的回退逻辑 |
| 编辑器功能与帮助文档 | [PaperForge #9](https://github.com/Mylavamsikrishna123/paperforge/issues/9) | 先核对已有快捷键，再实现可用 Esc 关闭的快捷键提示，检查键盘焦点能否回到编辑器 |
| 文档转换与测试样本 | [PaperForge #5](https://github.com/Mylavamsikrishna123/paperforge/issues/5) | 准备两份各含一条引用的 BibTeX 样例，验证转换后两条引用都能解析。真实 DOCX 导出需要 Pandoc |

独立的 [winpath-check](README.md) 可放到自己的仓库里。它不依赖 PaperForge，也不需要 GitHub 账号。建议先在本地使用，再按需加入 GitHub Actions。

