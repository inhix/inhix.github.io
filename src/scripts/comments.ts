/** Shows, sends, changes and deletes comments; the service is in /comments. */
import { forgetPass, readPass } from './author-pass';

/** An empty place, kept for the replies below it */
interface Gone {
  id: number;
  parent: number | null;
  created: number;
  gone: 'deleted' | 'waiting';
}

interface Comment {
  id: number;
  /** The comment that this one answers */
  parent: number | null;
  gone?: undefined;
  name: string;
  body: string;
  created: number;
  edited: number | null;
  author: boolean;
  mine: boolean;
  waiting: boolean;
}

interface Turnstile {
  render(element: HTMLElement, options: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
}

const keyName = 'comments-key';
/** Deeper replies stay in line, or they would get too narrow. */
const maxIndent = 3;
const section = document.querySelector<HTMLElement>('[data-comments]');
if (section) start(section);

function start(section: HTMLElement) {
  const find = <E extends HTMLElement>(selector: string) => section.querySelector<E>(selector)!;
  const { comments: post, url, siteKey } = section.dataset;
  // On their own page it is the page's title.
  const title = section.querySelector('[data-title]') ?? section.closest('.panel')!.querySelector('.panel__title')!;
  /** Leads to that page, in the phone themes */
  const open = section.querySelector<HTMLElement>('[data-open]');
  const status = find('[data-status]');
  const retry = find('[data-retry]');
  const list = find('[data-list]');
  const form = find<HTMLFormElement>('[data-form]');
  const nameLabel = find('[data-name]');
  const nameField = find<HTMLInputElement>('[name="name"]');
  const bodyField = find<HTMLTextAreaElement>('[name="body"]');
  const as = find('[data-as]');
  const error = find('[data-error]');
  const send = find<HTMLButtonElement>('[data-send]');
  const replying = find('[data-replying]');
  const cancel = find('[data-cancel]');
  const stop = find('[data-stop]');
  const home = form.parentElement!;
  const template = find<HTMLTemplateElement>('[data-comment]');

  /** Stands in for an account: whoever has it, wrote the comment. */
  let key: string | null = null;
  try {
    key = localStorage.getItem(keyName);
  } catch {
    // Storage can be blocked; comments can still be read and sent.
  }

  /** Lets this browser write as the author of the site */
  let pass = readPass();

  function makeKey() {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    key = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace('=', '');
  }

  function saveKey() {
    try {
      if (key) localStorage.setItem(keyName, key);
    } catch {
      // Only this page remembers the reader, then.
    }
  }

  async function call<T>(method: string, path: string, data?: object): Promise<T> {
    const response = await fetch(url + path, {
      method,
      headers: { ...(key && { Authorization: `Bearer ${key}` }), ...(pass && { 'Author-Pass': pass }), ...(data && { 'Content-Type': 'application/json' }) },
      body: data && JSON.stringify(data),
      signal: AbortSignal.timeout(15_000),
    }).catch(() => {
      throw new Error('The comments can’t be reached right now. Please try again later.');
    });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(answer.error ?? 'Something went wrong. Please try again later.');
    return answer;
  }

  const message = (problem: unknown) => (problem instanceof Error ? problem.message : String(problem));

  async function load() {
    retry.hidden = true;
    if (!list.childElementCount) status.textContent = 'Loading comments…';
    try {
      const { name, author, comments } = await call<{ name: string | null; author: boolean; comments: (Comment | Gone)[] }>(
        'GET',
        `/comments?post=${post}`,
      );
      // It has run out, or was never good.
      if (pass && !author) {
        pass = null;
        forgetPass();
      }
      const count = comments.filter((comment) => !comment.gone && !comment.waiting).length;
      title.textContent = count ? `Comments (${count})` : 'Comments';
      if (open) open.textContent = `Open comments (${count})`;
      const waiting = author ? comments.filter((comment) => !comment.gone && comment.waiting).length : 0;
      status.textContent = waiting
        ? `${waiting === 1 ? '1 comment waits' : `${waiting} comments wait`} for your approval.`
        : comments.length ? '' : 'No comments yet. Be the first.';
      if (open && waiting) open.textContent += `, ${waiting} to approve`;
      const target = replyTo;
      place(null); // Or it would go with the old list.
      list.replaceChildren(...showThreads(comments));
      place(target);
      as.hidden = !name;
      find('[data-as-name]').textContent = author ? `You are writing as ${name}, the author.` : `You are ${name} here.`;
      stop.hidden = !author;
      updateNote();
      nameLabel.hidden = Boolean(name);
      nameField.disabled = Boolean(name);
      form.hidden = false;
    } catch (problem) {
      status.textContent = message(problem);
      retry.hidden = false;
      form.hidden = !list.childElementCount;
    }
  }

  /** Threads that the reader has folded */
  const folded = new Set<number>();

  /** Every comment with its replies inside. The list comes oldest first, so what is answered is there already. */
  function showThreads(comments: (Comment | Gone)[]) {
    const shown = new Map<number | null, { item: HTMLElement; depth: number; name?: string }>();
    const tops: HTMLElement[] = [];
    for (const comment of comments) {
      const above = shown.get(comment.parent);
      const depth = above ? above.depth + 1 : 0;
      const item = show(comment, depth > maxIndent ? above?.name : undefined);
      item.toggleAttribute('data-deep', depth > maxIndent);
      shown.set(comment.id, { item, depth, name: comment.gone ? undefined : comment.name });
      if (above) above.item.querySelector('.comment__replies')!.append(item);
      else tops.push(item);
    }
    for (const [id, { item }] of shown) prepareFold(item, id!);
    return tops;
  }

  function prepareFold(item: HTMLElement, id: number) {
    const replies = item.querySelector<HTMLElement>('.comment__replies')!;
    const button = item.querySelector<HTMLElement>('[data-fold]')!;
    const count = replies.querySelectorAll('.comment').length;
    button.hidden = !count;
    const update = () => {
      const isFolded = folded.has(id);
      replies.hidden = !count || isFolded;
      button.ariaExpanded = String(!isFolded);
      button.textContent = `${isFolded ? 'Show' : 'Hide'} ${count === 1 ? 'reply' : `${count} replies`}`;
    };
    button.addEventListener('click', () => {
      if (!folded.delete(id)) folded.add(id);
      // The form would be hidden with them.
      if (folded.has(id) && replies.contains(form)) place(null);
      update();
    });
    update();
  }

  // Always as text, never as HTML: anybody can write these.
  function show(comment: Comment | Gone, to?: string) {
    const item = (template.content.cloneNode(true) as DocumentFragment).firstElementChild as HTMLElement;
    item.dataset.id = String(comment.id);
    if (comment.gone) {
      item.setAttribute('data-gone', '');
      for (const unused of item.querySelectorAll('.comment__head, [data-reply], [data-edit], [data-delete]')) unused.remove();
      item.querySelector('.comment__body')!.textContent =
        comment.gone === 'deleted' ? 'This comment was deleted.' : 'This comment was changed and waits for approval.';
      return item;
    }
    const part = <E extends HTMLElement>(selector: string) => item.querySelector<E>(selector)!;
    const time = part<HTMLTimeElement>('time');
    const date = new Date(comment.created);
    item.toggleAttribute('data-author', comment.author);
    part('.comment__name').textContent = comment.name;
    part('.comment__badge').hidden = !comment.author;
    time.dateTime = date.toISOString();
    time.textContent = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    part('.comment__state').textContent = comment.waiting
      ? pass ? 'Waits for your approval' : 'Only you see this until it is approved.'
      : comment.edited ? 'Edited' : '';
    part('.comment__body').textContent = comment.body;
    part('.comment__to').hidden = !to;
    part('.comment__to').textContent = to ? `to ${to}` : '';
    part('[data-reply]').hidden = comment.waiting;
    part('[data-reply]').addEventListener('click', () => {
      place({ id: comment.id, name: comment.name });
      (nameField.disabled ? bodyField : nameField).focus();
    });
    // With a pass, the reader is the author of the site.
    const canDecide = Boolean(pass) && comment.waiting;
    item.toggleAttribute('data-waiting', canDecide);
    part('[data-approve]').hidden = part('[data-trust]').hidden = !canDecide;
    part('[data-trust]').textContent = `Approve, and always allow ${comment.name}`;
    for (const button of item.querySelectorAll<HTMLButtonElement>('[data-approve], [data-trust]')) {
      button.addEventListener('click', async () => {
        button.disabled = true;
        const trust = button.matches('[data-trust]');
        await act(item, () => call('POST', `/comments/${comment.id}/approve`, { edited: comment.edited, trust }));
        list.querySelector<HTMLElement>(`[data-id="${comment.id}"] > .comment__main`)?.focus();
      });
    }
    part('[data-edit]').hidden = !comment.mine;
    part('[data-delete]').hidden = !comment.mine && !canDecide;
    part('[data-edit]').addEventListener('click', () => edit(item, comment));
    part('[data-delete]').addEventListener('click', async ({ currentTarget }) => {
      if (!confirm('Delete this comment for good?')) return;
      (currentTarget as HTMLButtonElement).disabled = true;
      await act(item, () => call('DELETE', `/comments/${comment.id}`));
    });
    return item;
  }

  /** Whoever answers with a nickname has read it. */
  function updateNote() {
    find('[data-note]').hidden = Boolean(pass) || (replyTo !== null && nameField.disabled);
  }

  let replyTo: { id: number; name: string } | null = null;
  const drafts = new Map<number | undefined, string>();

  /** Moves the form below the comment that it answers, or back to the end. */
  function place(target: typeof replyTo) {
    const item = target && list.querySelector(`[data-id="${target.id}"]:not([data-gone])`);
    const next = item ? target : null;
    if (next?.id !== replyTo?.id) {
      drafts.set(replyTo?.id, bodyField.value);
      bodyField.value = drafts.get(next?.id) ?? '';
      error.textContent = '';
    }
    replyTo = next;
    replying.hidden = cancel.hidden = !next;
    replying.textContent = next ? `Reply to ${next.name}` : '';
    updateNote();
    const isThere = item ? form.previousElementSibling === item.querySelector('.comment__main') : form.parentElement === home;
    if (isThere) return;
    removeCheck(); // It doesn't survive the move.
    if (item) item.querySelector('.comment__main')!.after(form);
    else home.append(form);
  }

  cancel.addEventListener('click', () => {
    const id = replyTo?.id;
    bodyField.value = '';
    place(null);
    list.querySelector<HTMLElement>(`[data-id="${id}"] [data-reply]`)?.focus();
  });

  stop.addEventListener('click', () => {
    pass = null;
    forgetPass();
    load();
  });

  /** The comment turns into a field, with the same buttons below it. */
  function edit(item: HTMLElement, comment: Comment) {
    const field = bodyField.cloneNode() as HTMLTextAreaElement;
    field.removeAttribute('name');
    field.setAttribute('aria-label', 'Change your comment');
    field.value = comment.body;
    const makeButton = (text: string) =>
      Object.assign(document.createElement('button'), { type: 'button', className: 'comments__link', textContent: text });
    const save = makeButton('Save');
    const cancel = makeButton('Cancel');
    const main = item.querySelector('.comment__main')!;
    const body = main.querySelector('.comment__body')!;
    const actions = main.querySelector('.comment__actions')!;
    const buttons = [...actions.children];
    body.replaceWith(field);
    actions.replaceChildren(save, cancel);
    cancel.addEventListener('click', () => {
      field.replaceWith(body);
      actions.replaceChildren(...buttons);
      actions.querySelector<HTMLElement>('[data-edit]')!.focus();
    });
    save.addEventListener('click', async () => {
      if (!field.value.trim()) return field.focus();
      save.disabled = true;
      await act(item, () => call('PATCH', `/comments/${comment.id}`, { body: field.value }));
      save.disabled = false;
    });
    field.focus();
  }

  async function act(item: HTMLElement, action: () => Promise<unknown>) {
    try {
      await action();
      await load();
    } catch (problem) {
      const state = item.querySelector('.comment__state')!;
      state.setAttribute('role', 'alert');
      state.textContent = message(problem);
      for (const button of item.querySelectorAll('button')) button.disabled = false;
    }
  }

  // Cloudflare's check for bots, loaded only when somebody starts to write
  let widget: string | undefined;
  let token = '';
  let isLoading = false;
  let isReady = false;
  let onToken: (() => void) | undefined;
  let onBlocked: (() => void) | undefined;

  const turnstile = () => (window as unknown as { turnstile: Turnstile }).turnstile;

  function removeCheck() {
    if (widget) turnstile().remove(widget);
    widget = undefined;
    token = '';
  }

  function prepareCheck() {
    // The author has shown who they are.
    if (pass) return;
    if (isReady && !widget) showCheck();
    if (isLoading) return;
    isLoading = true;
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.onload = () => {
      isReady = true;
      showCheck();
    };
    script.onerror = () => {
      isLoading = false;
      script.remove();
      onBlocked?.();
    };
    document.head.append(script);
  }

  function showCheck() {
    const place = find('[data-check]');
    widget = turnstile().render(place, {
      sitekey: siteKey,
      appearance: 'interaction-only',
      // The wide one needs 300 pixels.
      size: place.clientWidth < 300 ? 'compact' : 'flexible',
      theme: 'light',
      callback: (value: string) => {
        token = value;
        onToken?.();
      },
      'expired-callback': () => (token = ''),
    });
  }

  function getToken() {
    prepareCheck();
    return new Promise<string>((resolve, reject) => {
      if (token) return resolve(token);
      const fail = () => {
        clearTimeout(timer);
        reject(new Error('The check for bots didn’t finish. An ad blocker may have stopped it.'));
      };
      // Long enough to tick a box, for the few who get one
      const timer = setTimeout(fail, 30_000);
      onBlocked = fail;
      onToken = () => {
        clearTimeout(timer);
        resolve(token);
      };
    });
  }

  form.addEventListener('focusin', prepareCheck);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (send.disabled) return;
    send.disabled = true;
    send.textContent = 'Sending…';
    error.textContent = '';
    try {
      const proof = pass ? undefined : await getToken();
      // A token works once.
      token = '';
      onToken = undefined;
      if (!pass && !key) makeKey();
      let id: number;
      try {
        const data = { post, parent: replyTo?.id, name: nameField.value, body: bodyField.value, token: proof };
        ({ id } = await call<{ id: number }>('POST', '/comments', data));
      } finally {
        if (widget) turnstile().reset(widget);
      }
      if (!pass) saveKey();
      bodyField.value = '';
      if (replyTo) folded.delete(replyTo.id);
      place(null);
      await load();
      const sent = list.querySelector<HTMLElement>(`[data-id="${id}"] > .comment__main`);
      sent?.focus({ preventScroll: true });
      sent?.scrollIntoView({ block: 'nearest' });
    } catch (problem) {
      error.textContent = message(problem);
    }
    send.disabled = false;
    send.textContent = 'Send';
  });

  retry.addEventListener('click', load);

  // The phone themes show the link, the others the comments.
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      load();
    },
    // The second one is for the phones, where the screen scrolls and not the page.
    { rootMargin: '600px', scrollMargin: '600px' } as IntersectionObserverInit,
  );
  observer.observe(find('.comments__main'));
  if (open) observer.observe(open);

  // Back from the comments, the browser can show the post as it was left.
  addEventListener('pageshow', (event) => {
    if (event.persisted && open?.getClientRects().length) load();
  });
}
