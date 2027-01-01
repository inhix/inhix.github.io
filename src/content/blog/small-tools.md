---
title: 'Placeholder: a few small tools'
date: 2026-10-30
summary: A post with code in it, to see how that looks in every theme.
featured: true
category: Code
cover: ../../assets/blog/laptop-notebook.webp
coverAlt: A laptop and an open notebook on a wooden desk
---

This placeholder is about code, so that there is an example of a code block to look at. The code works, but it is only here as a sample.

## The problem

A post about code is easier to follow when it starts with the problem, in plain words. What was slow, repetitive or easy to get wrong? One paragraph is enough, and somebody who doesn't write code should be able to understand it.

![The parts of a typewriter, laid out in rows](../../assets/blog/typewriter-parts.webp)

## A first version

The first version can be short and a little naive. This one turns a title into the last part of an address:

```js
function slug(title) {
  return title
    .toLowerCase()
    .trim()
    .replaceAll(/[^a-z0-9]+/g, '-');
}
```

Names in the text, such as `slug` and `toLowerCase()`, look different from the words around them, so they are easy to spot.

## What was missing

This is where the text explains what the first version gets wrong. The example above, for instance, leaves a dash at the end when a title ends with a question mark.

![Ropes and tools hanging on the wall of a shed](../../assets/blog/tools.webp)

- It is fine for simple titles.
- It drops every letter with an accent.
- It needs a few tests.

## A better version

The second version fixes the most common case and leaves the rest for later. A good post says which cases those are, so that nobody copies the code and is surprised by it.

> Code is read more often than it is written.

![Glasses lying on a closed laptop](../../assets/blog/glasses.webp)

The end is a good place for a link to the full project, and for a sentence on what could come next.
