# テスト
Node回帰、Deno型・Edge実行、隔離PostgreSQL共有/削除、Live API負のアクセス、iPhone実機を区別する。対象SHA・結果・未実施をPRに記載。
| 実行 | 対象 | 結果 |
|---|---|---|
| [PR27回帰](https://github.com/chiuney/karaoke-log-dev/actions/runs/51009179679) | ac6505f（mainとファイル差分なし） | 成功 |
| [Pages](https://github.com/chiuney/karaoke-log-dev/actions/runs/51010084474) | d2ad8d7 | 成功 |
| [PR28初稿回帰](https://github.com/chiuney/karaoke-log-dev/actions/runs/51050675027) | 9d26825 | 成功 |
| [監視](https://github.com/chiuney/karaoke-log-dev/actions/runs/51034683773) | d2ad8d7 | workflow成功、Check servicesスキップ。正常稼働確認ではない |
[再レビュー対象コミット84f258aの回帰CI](https://github.com/chiuney/karaoke-log-dev/actions/runs/51054099248)は成功。独立再レビューではNode回帰、Deno型・実行、隔離PostgreSQL、削除排他制御、Live API負のアクセスの成功を確認。独立レビューでは3種類のanalysis.jsの合成songModel比較60件一致。全API同一性の証明ではない。最新iPhone実機結果は未確認。修正コミットのCIは別途PR上で確認する。

## UX-01 初回連携ガイド
2026-12-22、監査基準main 04a8fd1。図解作成前に、テスト専用ブックマークで追加・編集・URL置換・同一タブでのダミーコード実行をユーザーの画面と回答により確認した。専用コードの再発行や本番データ取得は検証に使用していない。実装後の端末表示および初見利用者テストではない。

2026-12-23、Nodeの対象テスト：`tests/import-guide.test.cjs` 3件と既存 `tests/import-delta.test.cjs` 4件、計7件成功。ローカル回帰は85件成功（上記7件含む、`tests/analysis-search.test.cjs` は大容量の辞書をローカル取得していないため未実施）。認証・発行・コピーはモックで検証し、実際のRPC・送信は実行していない。モジュール構文・HTMLのID重複・4図の存在を確認。全回帰CIの結果はPR上で確認する。実装画面のブラウザ目視確認はローカル実行環境にブラウザがないため未実施。

公開後のiPhone Safari実機確認（未実施）：
- 通常の取り込みと初回設定の入口を確認し、4ステップ・進捗・前後の遷移が正常。
- STEP 1：発行確認・取消の表示、既存コード再発行時の警告。動作確認のためだけに実トークンを再発行しない。
- STEP 2：図解の可読性・横はみ出しなし、追加メニュー・名前欄・長押し・URL欄・✓/保存の位置、折りたたみ案内。専用のテスト用ブックマークと外部送信しないダミーコードで保存・実行・削除を確認し、既存設定を変更しない。コードがない場合の復帰案内も確認。
- STEP 3・4：主ボタン、うたスキリンク、一覧画面での実行・中断時案内。設定済み利用者は従来の通常取り込みを行えることを確認（実際の取り込みは本人の意図した操作時のみ）。
- 初見利用者が個別説明なしで進めるか、迷った箇所と復帰の可否を記録。試験対象端末・iOS・Safariレイアウト・SHA・項目別結果を記録し、未確認を合格扱いしない。

ゲスト公開範囲v0.4: strict allowlist・旧キャッシュ互換・模擬入力の実HTTP・プレビューとゲストHTMLの一致・本人状態復元・ブラウザ320/375/430pxを検証。実稼働の正/負HTTP・実機と目視レビューは別途記録し、未検証ならマージ不可。
