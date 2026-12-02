---
description: 現在の差分を code-reviewer サブエージェントでレビューする
argument-hint: "[対象ファイルや観点]"
---

`code-reviewer` サブエージェントを使い、現在の未コミット差分（`git diff HEAD`）をレビューしてください。
対象・観点の指定: $ARGUMENTS

指摘は重大度（高/中/低）順に、`ファイル:行` と修正案を添えて報告してください。
