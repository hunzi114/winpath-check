# winpath-check

A dependency-free Node.js CLI to catch Git paths that collide or fail to check out on Windows. Run it in any Git working tree. It checks the index by default and never writes to the repository.

```sh
node check.mjs
node check.mjs --head --json
node --test check.test.mjs
```

Requires Node.js 22+. Git is needed only for index and HEAD checks. Exit codes are 0 for no findings, 1 for path issues and 2 for an execution error. For another repository, run the script by absolute path from inside that repository.

## Try a portable example

Run these commands in the directory containing `check.mjs` and [example.json](example.json). No Git checkout or installation of dependencies is needed.

```sh
node check.mjs --paths example.json
node check.mjs --paths example.json --json
```

The example intentionally returns exit code 1 and prints `manifest | 9 paths | 5 issues`. Each row below shows one way to fix a finding. Apply all five to a copy of the JSON file and rerun the command. The result should be 9 paths, 0 issues and exit code 0.

| Finding | Example | Suggested change |
| --- | --- | --- |
| Case collision | `paper/Main.tex` and `paper/main.tex` | Compare the contents first. Give the second file a distinct name such as `paper/appendix.tex`. |
| Device name | `aux.txt` | Use `auxiliary.txt`. Adding an extension alone does not help. |
| File and directory overlap | file `images` and file `Images/cover.png` | Rename the first file to `image-list.txt`. |
| Trailing dot | `notes/draft.` | Use `notes/draft.txt`. |
| Invalid character | `logs/09:30.txt` | Use `logs/09-30.txt`. |

The two unaffected examples are `论文/摘要.tex` and `appendix/main.tex`. A matching basename in another folder is fine.

For a custom manifest, use a UTF-8 JSON array of relative file names separated into components with `/`. Empty components, `.`, `..` and NUL are rejected as malformed input. The checker only reads the list. It never opens the listed files. Repeated identical records count toward the total but do not trigger a case collision. Use one input mode per run.

## PaperForge contribution

[PaperForge PR #11](https://github.com/Mylavamsikrishna123/paperforge/pull/11) addresses [issue #10](https://github.com/Mylavamsikrishna123/paperforge/issues/10) by rejecting colliding ZIP paths before modifying the workspace. The [standalone patch](paperforge-10.patch) adds validation and two regression tests. See the [Windows test report](contribution-notes.md) and [upstream MIT notice](PaperForge-LICENSE.txt). The checker runs independently of this patch.

## 中文使用说明

提交前找出在 Windows 上可能互相覆盖或无法检出的 Git 路径。只需 Node.js 22+，检查仓库时另需 Git。脚本不改名、不读待检查文件的正文、不安装钩子。

没有仓库也可以试用。在本项目根目录执行 `node check.mjs --paths example.json`，会看到 9 条路径、5 个问题。退出码 1 表示成功检测到示例中的问题。把示例复制一份，按上表修改文件名再检查，退出码应变为 0。

也可以传入自己的 UTF-8 JSON 数组，例如 `["论文/摘要.tex", "one/main.tex", "two/Main.tex"]`。路径用正斜杠分隔。不需要在磁盘上创建这些文件。加上 `--json` 可取得结构化结果，`--paths` 和 `--head` 不能同时使用。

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


