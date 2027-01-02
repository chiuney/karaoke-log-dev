# B-16 録画・trace照合と同期精度評価の隔離手順
対象: B専用ブランチ。本番、認証、DB、製品選定、既存評価基準は変更しない。

## 再現（合成データのみ、Python 3.11+ / Node 22+ / FFmpeg・FFprobe）
```sh
python3 scripts/prc-b-calibration-binding-fixture.py artifacts/prc-b-binding
node scripts/prc-b-score-fixture.mjs artifacts/prc-b-score artifacts/prc-b-binding
```
録画は合成生成のみ。実曲やユーザーデータは使用しない。fixtureのレビューは生成条件から付与した合成注釈であり、実映像の文字認識・人手による独立確認ではない。合成評価は正式0件。

## 校正録画の照合
```sh
python3 scripts/prc-b-calibration-analyze.py recording.mov --roi W H X Y --audio-threshold THRESHOLD --video-threshold THRESHOLD --trace calibration.json --review frame-review.json
```
実画面の白黒領域と音声閾値は録画で確認した値を指定（曲別同期調整ではない）。開始前から終了後まで録画し、全UUIDと各イベント番号が読めるフレームを独立に観測する。フレームレビュー形式は合成fixtureを参照: schema、recordingSha256、traceSha256、observedTag、tagFramePts、events[各 id, framePts]。PTSはffprobeの整数pts（秒ではない）。全UUIDが識別できない、番号が欠落/重複、指定フレームが存在しない、音声の900～1300Hz各識別が不能なら不成立。結果は対応確認の診断のみで captureIdentityVerified=false, avSkewVerified=false, formalMeasurement=false。

## 正式計算アダプタ
```sh
node scripts/prc-b-score-recording.mjs manifest.json
```
manifestの作成見本は `scripts/prc-b-score-fixture.mjs` および実行後の artifacts/prc-b-score/manifest.json。実データのパスはローカルのみ。manifestには校正録画、校正trace、独立注釈、解析JSON、独立AV校正根拠とレビュー、歌唱・表示録画/trace/レビュー/時計対応根拠、事前確定した観測行と表示観測が必要。既存 `prepareIndependentSample` と `evaluateFormalSyncEvidence` を変更せず使用する。

### 独立レビューワーの要件
- 実機は iphone_safari または iphone_pwa の別々の観測。同じdeviceKeyと収録方法に限定。合成は synthetic 以外で通さない。
- 物理的・独立AV基準の記録を原本として添付する（校正録画/traceのJS予定時刻、同一録画で観測した音声映像差のみ、頻度や平均間隔を代用しない）。独立レビューには根拠SHA-256、対象校正診断SHA-256、方法、環境、端末キー、上限秒、レビューワーIDを記録。
- 歌唱音声と表示の各観測は同一試行のタグ/記録済みアンカーと実PTSを確認し、時計対応の根拠・上限を記録する。表示は実際の隣接フレームPTSでブラケット。歌唱は独立音声観測と実音声サンプル時刻でブラケット、歌唱行の認識は独立観測者が実施。自動音声認識で歌詞行の内容を確定する機能ではない。
- 歌唱・表示の最大イベント観測幅、時計対応誤差、A/V上限と既存の各再生時計最大ブラケット幅を保守的に合算。100msを超過すれば既存計算が未測定扱い。測定方法の検証・人による独立証拠のレビューは不可欠。アダプタはレビューの真実性や実機物理誤差を自動証明するものではない。
- 歌唱行の事前確定、表示不一致、手動補正禁止と楽曲別事前調整禁止、誤差基準は既存PM承認を維持。raw録画/traceや歌詞本文、認証情報をGitHubに登録しない。

現時点は合成検証のみ。実機の配備・認可確認、独立AV参考証拠、実プレイヤー供給頻度/iPhone負荷、実歌唱の行認識/表示観測は未完了。統合担当による配備準備と、独立AV参考証拠の入手方法確定まではユーザーに録画を依頼しない。
