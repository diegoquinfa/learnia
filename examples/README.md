# Example courses

Files to try the import with: download one, open **Courses → Import** in Learnia and choose it. Nothing is installed until you confirm.

| File | What it holds | Language |
| --- | --- | --- |
| [`learning-how-to-learn.learnia.json`](./learning-how-to-learn.learnia.json) | A course: 2 modules, 6 lessons and 6 quizzes on how to study | English |
| [`fundamentos-web.learnia.json`](./fundamentos-web.learnia.json) | A program: 2 courses, 6 lessons and 6 quizzes on HTML and CSS | Spanish |

They are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): use them, change them and share them, with credit to Learnia.

To check a download, compare it with [`SHA256SUMS`](./SHA256SUMS):

```bash
sha256sum --ignore-missing -c SHA256SUMS
```

After editing a file, write the digests again with `sha256sum *.learnia.json > SHA256SUMS`. The tests fail when they do not match, when a file cannot be installed, or when a lesson has no text or no quiz.
