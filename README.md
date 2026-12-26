# winpath-check

A dependency-free Node.js CLI to catch Git paths that collide or fail to check out on Windows. Run it in any Git working tree. It checks the index by default and never writes to the repository.

```sh
node check.mjs
node check.mjs --head --json
node --test check.test.mjs
```

Requires Node.js 22+ and Git. Exit codes are 0 for no findings, 1 for path issues and 2 for an execution error. For another repository, run the script by absolute path from inside that repository.

## PaperForge contribution

[Issue #10](https://github.com/Mylavamsikrishna123/paperforge/issues/10) covers a related ZIP import case. The [standalone patch](paperforge-10.patch) adds validation and two regression tests. See the [proposed PR text](paperforge-PR.md), [Windows test report and contribution notes](contribution-notes.md) and [upstream MIT notice](PaperForge-LICENSE.txt). The checker runs independently of this patch.

## 中文使用说明

提交前找出在 Windows 上可能互相覆盖或无法检出的 Git 路径。只需 Node.js 22+ 和 Git，无需 npm、网络或令牌。脚本只读取 Git 路径，不改名、不读文件正文、不安装钩子。

## 直接运行

将本项目的脚本和示例工作流复制到目标仓库的 `winpath-check` 子目录，不包含 .git 文件夹。在仓库根目录执行以下命令。

```sh
node winpath-check/check.mjs
node winpath-check/check.mjs --head --json
node --test winpath-check/check.test.mjs
```

也可在目标仓库内用脚本的绝对路径运行。脚本根据当前工作目录选择仓库。

- 默认扫描完整 Git 暂存区，包括已跟踪且未修改的路径。新文件要先 `git add` 才会被检查。子模块只检查其入口名称。
- `--head` 改为读取最近一次提交，适合 CI 或尚未检出文件的仓库。首次提交前请使用默认模式。
- `--json` 输出机器可读的结果。退出码 0 表示未发现问题，1 表示有路径风险，2 表示命令出错，例如无法读取仓库或文件名不是有效 UTF-8。

## 怎么读结果

例如 Git 中同时存在 `Src/Main.tex` 和 `src/main.tex` 时，会得到类似的提示。

```text
[case-collision] "src/main.tex" <-> "Src/Main.tex"
  Rename one file so the paths differ beyond letter case
HEAD | 2 paths | 1 issues
```

先在能同时看到两个文件的区分大小写的工作区比较内容，再将其中一个改为含义明确的不同名字，并更新引用。不要在已经丢失其中一份内容的工作区直接覆盖。

| 检查项 | 示例 |
| --- | --- |
| 大小写冲突 | `Main.tex` 和 `main.tex` |
| 文件与目录冲突 | 文件 `Docs` 和路径 `docs/guide.md` |
| 设备名 | `NUL.txt`、`com1/data` |
| 非法字符或结尾 | `a:b`、末尾带空格或点的文件名 |
| 单段长度 | 一个名称超过 255 个 UTF-16 代码单元 |

## 接入 GitHub Actions

从仓库根目录执行以下 PowerShell 命令。示例不会覆盖同名工作流。

```powershell
New-Item -ItemType Directory -Force .github/workflows | Out-Null
if (Test-Path .github/workflows/windows-paths.yml) { throw 'Workflow already exists' }
Copy-Item winpath-check/windows-paths.yml .github/workflows/windows-paths.yml
git add winpath-check/check.mjs .github/workflows/windows-paths.yml
```

工作流使用只读权限，在 Linux 上检出仓库并扫描提交。这样即使某个文件无法在 Windows 检出，也能定位到具体路径。工作流模板尚未在 GitHub 托管环境运行。

## 检查边界

此工具按常见 Windows 文件系统规则做预检。大小写比较使用 JavaScript `toLowerCase()`，对特殊 Unicode 字符可能与具体卷有差异。仅目录大小写不同且子文件名不冲突时允许合并。脚本不推算检出根目录长度、短文件名别名或符号链接目标。Git 路径列表上限为 128 MiB。

参考 [Windows 文件命名约定](https://learn.microsoft.com/windows/win32/fileio/naming-a-file) 和 [git ls-files](https://git-scm.com/docs/git-ls-files)。


