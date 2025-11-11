# Gemini Computer Use統合ガイド

Open Super AgentにGemini Computer Use Previewを統合しました。AIが画面を見ながら自律的にブラウザを操作できます。

## セットアップ

### 1. Gemini APIキーの取得

1. [Google AI Studio](https://aistudio.google.com/app/apikey)にアクセス
2. 「Create API Key」をクリック
3. APIキーをコピー

### 2. 環境変数の設定

`.env.local`ファイルにGemini APIキーを追加：

```bash
GEMINI_API_KEY=your_gemini_api_key_here
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 3. Pythonパスの確認

Gemini Computer Use Previewがインストールされていることを確認：

```bash
cd "/Users/higataiyu/ブラウザー操作/computer-use-preview"
source .venv/bin/activate
python main.py --query="test" --env=playwright
```

## 使い方

### Open Super Agent内での使用

1. Open Super Agentを起動
2. チャットで以下のように指示：

```
YouTubeにログインして、アナリティクスページを開いてください
```

または

```
Geminiエージェントを使って、YouTubeで「AI tutorials」を検索してください
```

### ライブビュー機能

Gemini Computer Useツールを実行すると：

1. ツールの結果に`liveViewUrl`が含まれます
2. `BrowserOperationSidebar`が自動的に開きます
3. **AIがブラウザを操作している様子をリアルタイムで表示**

### 利用可能なツール

#### `gemini-computer-use`

AI駆動のブラウザ自動化ツール。自然言語でタスクを指示するだけで、AIが：
- 画面を認識
- 要素を特定
- クリック、入力、スクロールなどを実行
- タスク完了まで自律的に動作

**パラメータ:**
- `query` (必須): 自然言語でのタスク指示
  - 例: "YouTubeアナリティクスのデータを取得して"
- `initialUrl` (オプション): 開始URL（デフォルト: https://www.google.com）
- `highlightMouse` (オプション): マウスカーソルをハイライト表示
- `model` (オプション): 使用するGeminiモデル

**出力:**
- `sessionId`: セッションID
- `liveViewUrl`: リアルタイムでブラウザ操作を確認できるURL
- `message`: 実行結果のメッセージ

#### `gemini-screenshot-stream`

Geminiセッションの最新スクリーンショットを取得します（内部で使用）。

## 実装の特徴

### 🎯 自律性

```
従来のツール（Browserbase/Playwright MCP）:
→ 「ボタンをクリック」「フォームに入力」など細かい指示が必要

Gemini Computer Use:
→ 「YouTubeアナリティクスのデータを取得して」だけで全部やってくれる
```

### 🖼️ ライブビュー

- AIが操作している画面をリアルタイム表示
- スクリーンショットを定期取得（1秒ごと）
- Open Super Agent内のBrowserOperationSidebarで表示

### 🔐 ログイン状態

- Playwrightのプロファイル永続化を使用
- 一度ログインすれば次回も自動ログイン

## トラブルシューティング

### GEMINI_API_KEYエラー

`.env.local`にAPIキーが設定されているか確認してください。

### Pythonプロセスエラー

```bash
cd "/Users/higataiyu/ブラウザー操作/computer-use-preview"
source .venv/bin/activate
pip install -r requirements.txt
playwright install chrome
```

### パスエラー

`geminiComputerUseTool.ts`のpythonScriptPathが正しいか確認してください。

## 使用例

### YouTube Analyticsの自動分析

```
指示: "YouTubeアナリティクスにログインして、先月の再生回数トップ10の動画タイトルと再生回数を取得して、表にまとめてください"

Geminiが自動的に:
1. YouTubeにログイン
2. YouTube Studioに移動
3. アナリティクスページへ遷移
4. データを認識・抽出
5. 表形式で整理
```

### Webリサーチの自動化

```
指示: "最新のAIニュースをGoogleで検索して、トップ5のニュースサイトを訪問して、各サイトの主要なポイントを抽出してください"

Geminiが自動的に:
1. Google検索
2. 検索結果からトップ5をクリック
3. 各ページを読み込み
4. 重要情報を抽出
5. まとめて報告
```

## 制限事項

- Gemini API無料枠: 15 RPM (Requests Per Minute)
- スクリーンショットベースのため、Playwright MCPより遅い
- 複雑なタスクは時間がかかる場合がある

## Playwright MCPとの使い分け

| 用途 | Gemini Computer Use | Playwright MCP |
|------|-------------------|---------------|
| **自律的な複雑タスク** | ⭐⭐⭐⭐⭐ | ⭐⭐ |
| **精密なデータ抽出** | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ |
| **速度** | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ |
| **コスト** | 🆓 無料枠 | 🆓 完全無料 |

**推奨**: 両方を用途に応じて使い分ける
- 複雑な操作 → Gemini Computer Use
- データ抽出 → Playwright MCP

