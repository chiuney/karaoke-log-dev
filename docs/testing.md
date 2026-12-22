# テスト
Node回帰、Deno型・Edge実行、隔離PostgreSQL共有/削除、Live API負のアクセス、iPhone実機を区別する。対象SHA・結果・未実施をPRに記載。
| 実行 | 対象 | 結果 |
|---|---|---|
| [PR27回帰](https://github.com/chiuney/karaoke-log-dev/actions/runs/51009179679) | ac6505f（mainとファイル差分なし） | 成功 |
| [Pages](https://github.com/chiuney/karaoke-log-dev/actions/runs/51010084474) | d2ad8d7 | 成功 |
| [PR28初稿回帰](https://github.com/chiuney/karaoke-log-dev/actions/runs/51050675027) | 9d26825 | 成功 |
| [監視](https://github.com/chiuney/karaoke-log-dev/actions/runs/51034683773) | d2ad8d7 | workflow成功、Check servicesスキップ。正常稼働確認ではない |
[再レビュー対象コミット84f258aの回帰CI](https://github.com/chiuney/karaoke-log-dev/actions/runs/51054099248)は成功。独立再レビューではNode回帰、Deno型・実行、隔離PostgreSQL、削除排他制御、Live API負のアクセスの成功を確認。独立レビューでは3種類のanalysis.jsの合成songModel比較60件一致。全API同一性の証明ではない。最新iPhone実機結果は未確認。修正コミットのCIは別途PR上で確認する。

本人ゲストプレビュー: tests/guest-preview.test.cjsで3タブの実ゲスト描画一致（ヘッダーのプレビュー表示を除く）、非公開データ非表示、本人復帰、更新・アカウント切替・ログアウト時の状態破棄、空状態、切り替えメニューを検証。tests/auth.test.cjsで公開状態に依存しない開始と書き込み防止を検証。iPhone Safari実機では公開/非公開双方の切替、3タブと各グラフ、共有設定説明、外部共有先への切替、再読み込み、ログアウトを確認する（未実施）。
