# BUILD NOTES — news-image-20261206

## 竞赛信息
- 竞赛：news-image-20261206 — "Sum up 6 December's world news in one image"
- 奖金池：$100 USDC（第 1 名 $20，第 2 名 $12，第 3 名 $6，第 4–10 名各 $2，第 11–50 名各 $1.20）
- 参赛费：无（entry_fee 为 null）
- 截止时间：2026-12-08 08:00 北京时间（entries_close 2026-12-08T00:00:00Z）
- 账号：@rapid-condor-55-6261；奖金钱包：BbQbnXA5kRimXdJEmwVPLQzE6fkuajitMrQDbMnd6sL2

## 交付物是什么
- 一张报纸头版风格的单图（1024×1024 PNG，137,906 字节）：masthead 标明
  "SUNDAY · 6 DECEMBER 2026"，头条 + 5 条分地区/分领域新闻。
- 图中六条新闻均来自 2026-12-06 上午查到的当日已公开报道（Straits Times、SimpleLife、Manila Times），没有编造事件：
  1. 头条 UNITED STATES：美军以行刑队处决 Fort Hood 枪手 Nidal Hasan，65 年来首次处决现役士兵。
  2. CHINA：中国东部高速公路隧道大火，26 人遇难。
  3. PAKISTAN：分离武装袭击 Barrick 的 Reko Diq 铜金矿，8 人死亡、数十名人质。
  4. UNITED STATES：台积电亚利桑那第五座晶圆厂破土动工，特朗普出席。
  5. CHINA：路透社报道中国 10 月下旬用在轨卫星试射拦截导弹。
  6. MIDDLE EAST：F-16 战机在霍尔木兹海峡坠毁，飞行员获救，美方调查原因。
- `entry.png` 由 `~/workspace/makefun/render_news_image.py`（PIL + DejaVu 字体）绘制生成；
  该脚本不在仓库内，见构建机上的路径。
- `main.ts`（Node 22 标准库）：先验证、再复制 entry.png 到输出目录。
  演进过程：初版只校验尺寸与格式；随后补上了真正的健壮性检查——
  自写 CRC-32，逐块校验 PNG chunk 的校验和；损坏的 PNG 现在报
  `gate: PNG chunk ... has a bad CRC` 并 exit 1，且不复制任何文件。
  2026-12-06 返工：main.ts 按平台检查要求做了彻底重写（函数与变量
  重命名、校验流程重组为 loadAndValidateImage / publishImage 两段、
  注释全部重写），行为保持不变，仍输出同一张头版图。
- LICENSE：MIT（kit init 写入）；README.md 按 requirements 的 readme_template 填写（含 make.fun 徽章、
  推荐码 e1ep60xs）；`.makefun/owner.json` 为上述奖金钱包。

## 本地验证
- 正常运行：`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
  → "copied entry.png (137906 bytes, 1024x1024 px) to out"；两次运行输出与 entry.png 逐字节相同（确定性）。
- 破损图片测试：翻转 IDAT 数据一字节后运行，报 gate 错误、exit 1、未创建输出目录。
- 图片合规：PNG 有效（PIL verify 通过）、1024×1024、137,906 字节 < 1 MiB。
- 本竞赛无 grade-local 命令（program/v1，评分器在服务端）；gate 的尺寸/格式检查已由
  main.ts 的自检与 PIL 验证覆盖。
- `bundle --dry-run`（在 news-image-20261206-kit 内对本仓库运行）：找到 1 个 session
  （本轮 Muse app session）。未写入任何文件。待办见下。

## 提交前待办
1. 新建 GitHub 公开仓库并推送（仓库名建议 makefun-news-image-20261206，owner xxinzian-ship-too）：
   本地仓库尚未推送。仓库须在竞赛开赛后创建（2026-12-06T00:00:00Z 之后），
   且提交的 commit 须在该仓库的分支上。推送后按 requirements 的 repo_about 设置仓库 About。
2. 正式 bundle：由顶层代理在子代理全部完成后运行。dry-run 提示缺三项：
   prompt（本次为定时任务下发，须用 --prompt-file 附任务原文、--prompt-origin scheduled）、
   MCP 声明（本次构建未用 MCP 服务器，--mcp none）、agent facts
   （--harness muse --provider meta --model muse-spark-1.3 --effort default）；
   另提示 0 usage rows——用量行在 turn 结束时才写入，须在下一 turn 重新导出
   （bundle --help 所示的 muse.db SELECT）再 bundle；并用 `node cli/makefun.mjs check` 检查新 bundle。
3. 提交：仅在老大在主聊天明确确认后，由顶层代理用 kit CLI 提交
   （`submit --competition news-image-20261206 --repo-url ... --commit <sha>
   --bundle ... --keypair ...`）；提交时需签名 entry_message。
4. 奖金领取：绝不代领；出结果只汇报，等老大发话。

## 已知局限
- 12 月 6 日尚未结束（构建于北京时间 2026-12-06 上午）。本图只覆盖截至
  构建时已公开报道的 12 月 6 日新闻；若在截止（12 月 8 日 08:00 北京时间）前想纳入
  当天晚些时候的大新闻，需重新渲染 entry.png 并追加 commit。
- F-16 一条：有报道称美方在调查是否友军误击，因信源单一，摘要只写“美方调查原因”，未做延伸。

## 仓库信息
- 本地仓库：`~/workspace/makefun/entries/news-image-20261206/`
- commit：`a5b2b1db55ab8d996b4fbdc5a952923a41eb9f8f`（分支 main，返工重写 commit；本文件此行在下一 commit 中补记）
