/** Shows, sends, changes and deletes comments; the service is in /comments. */
interface Comment {
  id: number;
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
}

const keyName = 'comments-key';
const section = document.querySelector<HTMLElement>('[data-comments]');
if (section) start(section);

function start(section: HTMLElement) {
  const find = <E extends HTMLElement>(selector: string) => section.querySelector<E>(selector)!;
  const { comments: post, url, siteKey } = section.dataset;
  const title = find('.comments__title');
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
  const template = find<HTMLTemplateElement>('[data-comment]');

  /** Stands in for an account: whoever has it, wrote the comment. */
  let key: string | null = null;
  try {
    key = localStorage.getItem(keyName);
  } catch {
    // Storage can be blocked; comments can still be read and sent.
  }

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
      headers: { ...(key && { Authorization: `Bearer ${key}` }), ...(data && { 'Content-Type': 'application/json' }) },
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
      const { name, comments } = await call<{ name: string | null; comments: Comment[] }>('GET', `/comments?post=${post}`);
      const count = comments.filter(({ waiting }) => !waiting).length;
      title.textContent = count ? `Comments (${count})` : 'Comments';
      status.textContent = comments.length ? '' : 'No comments yet. Be the first.';
      list.replaceChildren(...comments.map(show));
      as.hidden = !name;
      as.textContent = name && `You are ${name} here.`;
      nameLabel.hidden = Boolean(name);
      nameField.disabled = Boolean(name);
      form.hidden = false;
    } catch (problem) {
      status.textContent = message(problem);
      retry.hidden = false;
      form.hidden = !list.childElementCount;
    }
  }

  // Always as text, never as HTML: anybody can write these.
  function show(comment: Comment) {
    const item = (template.content.cloneNode(true) as DocumentFragment).firstElementChild as HTMLElement;
    const part = <E extends HTMLElement>(selector: string) => item.querySelector<E>(selector)!;
    const time = part<HTMLTimeElement>('time');
    const date = new Date(comment.created);
    item.toggleAttribute('data-author', comment.author);
    part('.comment__name').textContent = comment.name;
    part('.comment__badge').hidden = !comment.author;
    time.dateTime = date.toISOString();
    time.textContent = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    part('.comment__state').textContent = comment.waiting
      ? 'Only you see this until it is approved.'
      : comment.edited ? 'Edited' : '';
    part('.comment__body').textContent = comment.body;
    part('.comment__actions').hidden = !comment.mine;
    part('[data-edit]').addEventListener('click', () => edit(item, comment));
    part('[data-delete]').addEventListener('click', async ({ currentTarget }) => {
      if (!confirm('Delete this comment for good?')) return;
      (currentTarget as HTMLButtonElement).disabled = true;
      await act(item, () => call('DELETE', `/comments/${comment.id}`));
    });
    return item;
  }

  /** The comment turns into a field, with the same buttons below it. */
  function edit(item: HTMLElement, comment: Comment) {
    const field = bodyField.cloneNode() as HTMLTextAreaElement;
    field.removeAttribute('name');
    field.setAttribute('aria-label', 'Change your comment');
    field.value = comment.body;
    const save = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Save' });
    const cancel = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Cancel' });
    item.querySelector('.comment__body')!.replaceWith(field);
    item.querySelector('.comment__actions')!.replaceChildren(save, cancel);
    cancel.addEventListener('click', () => {
      const shown = show(comment);
      item.replaceWith(shown);
      shown.querySelector<HTMLElement>('[data-edit]')!.focus();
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
  let onToken: (() => void) | undefined;
  let onBlocked: (() => void) | undefined;

  function prepareCheck() {
    if (isLoading) return;
    isLoading = true;
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.onload = () => {
      const { turnstile } = window as unknown as { turnstile: Turnstile };
      widget = turnstile.render(find('[data-check]'), {
        sitekey: siteKey,
        appearance: 'interaction-only',
        size: 'flexible',
        theme: 'light',
        callback: (value: string) => {
          token = value;
          onToken?.();
        },
        'expired-callback': () => (token = ''),
      });
    };
    script.onerror = () => {
      isLoading = false;
      script.remove();
      onBlocked?.();
    };
    document.head.append(script);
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
      const proof = await getToken();
      // A token works once.
      token = '';
      onToken = undefined;
      if (!key) makeKey();
      try {
        await call('POST', '/comments', { post, name: nameField.value, body: bodyField.value, token: proof });
      } finally {
        (window as unknown as { turnstile: Turnstile }).turnstile.reset(widget!);
      }
      saveKey();
      bodyField.value = '';
      await load();
    } catch (problem) {
      error.textContent = message(problem);
    }
    send.disabled = false;
    send.textContent = 'Send';
  });

  retry.addEventListener('click', load);

  // Hidden in the phone themes, so nothing loads there until the theme changes
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      load();
    },
    { rootMargin: '600px' },
  );
  observer.observe(find('.comments__main'));
}
