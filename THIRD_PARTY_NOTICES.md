# Third-party notices

## ai-job-search

Parts of ApplyMate are adapted from the ai-job-search project
(https://github.com/ai-job-search-dev/ai-job-search):

- `src/lib/writing/rules.ts`: writing-style and "echo trap" rules (from `03-writing-style.md` and `10-echo-traps.md`).
- `src/lib/matching/gates.ts`: the eligibility and language gate approach (from `04-job-evaluation.md`).
- `src/lib/ai/claude.ts` (`aiReviewDraft`): the drafter-reviewer loop idea.
- `src/lib/followups.ts`: the follow-up rules (quiet period, drafts only, at most two follow-ups, thank-you note after an interview), from the `/outcome` command.

The ideas and rule text were rewritten for ApplyMate; no code was copied. The original is distributed under this license:

```
MIT License

Copyright (c) 2026 Mads Lorentzen

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
