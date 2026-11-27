# Caption Deco（Premiere Pro パネル）試作版

Caption Styler とセットで使う Premiere Pro 用パネルです。

1. **座布団・フチを全テロップに**：Caption Styler を設定したテロップを1つ選んでボタンを押すと、同じトラックのグラフィックテロップ全部に同じ設定を付けます。
2. **話者アイコン・座布団画像を一括配置**：テロップ先頭の名前（「佐藤：」「【佐藤】」）か、トラック（V2=佐藤）で話者を見分け、各テロップと同じ長さでアイコン画像と座布団画像（ネットのフリー素材など）を置きます。座布団画像はテロップより下の空きトラックに置きます。配置先に映像などがある区間は上書きせずスキップします。

## 試し方（Windows）

1. `CaptionDeco` フォルダを `C:\Users\<ユーザー名>\AppData\Roaming\Adobe\CEP\extensions\` にコピーします（フォルダがなければ作ります）。
2. 署名前の試作なので、PowerShell で次を1回実行します。
   ```
   reg add HKCU\Software\Adobe\CSXS.11 /v PlayerDebugMode /t REG_SZ /d 1 /f
   reg add HKCU\Software\Adobe\CSXS.12 /v PlayerDebugMode /t REG_SZ /d 1 /f
   ```
3. Premiere を再起動し、メニューの「ウィンドウ > エクステンション > Caption Deco」を開きます。

Mac は `~/Library/Application Support/Adobe/CEP/extensions/` にコピーし、`defaults write com.adobe.CSXS.11 PlayerDebugMode 1` と `defaults write com.adobe.CSXS.12 PlayerDebugMode 1` を実行します。

## 制限（試作版）

- 「名前を消す」は Premiere の内部形式に依存する試験機能です。失敗したテロップは件数を表示します。
- トラックごとモードで複数人のテロップが同時に出る場合、アイコンは同じトラックに上書きされます。話者ごとに別のアイコントラックを指定して2回実行してください。
- 販売時は ZXP 署名を行い、PlayerDebugMode の設定を不要にします。
