---
sidebar_position: 6
title: Known issues
---

# Known issues

## Fixed crop size

`cropSize` is available, but `aspect` is usually the better API. Fixed crop dimensions make responsive layouts harder and are easy to get wrong.

Use `cropSize` only when the crop UI must match exact pixel dimensions.
