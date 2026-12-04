import DOMPurify from 'dompurify';
import { marked } from 'marked';

const STORAGE_KEY = 'wayfinder.chatbot.v1';
const MAX_HISTORY = 10;
const MAX_MESSAGE_LENGTH = 800;
const MAX_STORED_TURNS = 60;
const GREETING = 'Halo! Ada destinasi wisata di Sumatera Utara yang ingin Anda cari atau tanyakan?';
const QUICK_REPLIES = [
    'Berapa total destinasi wisata di Sumut?',
    'Rekomendasi wisata untuk berkemah',
    'Wisata alam gratis di Samosir',
    'Wisata rating tertinggi di Medan',
    'Info lengkap Istana Maimun',
];

const welcomeTurn = () => ({ role: 'model', text: GREETING, status: 'complete' });

marked.setOptions({
    breaks: true,
    gfm: true,
});

const csrfToken = () => document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ?? '';

const renderMarkdown = (text) => {
    const safeHtml = DOMPurify.sanitize(marked.parse(String(text ?? ''), { async: false }), {
        USE_PROFILES: { html: true },
        FORBID_TAGS: ['button', 'embed', 'form', 'iframe', 'input', 'object', 'script', 'style'],
        FORBID_ATTR: ['onerror', 'onload', 'onclick', 'style'],
    });
    const template = document.createElement('template');

    template.innerHTML = safeHtml;
    template.content.querySelectorAll('a[href]').forEach((link) => {
        link.classList.add('underline', 'font-semibold', 'text-amber-800', 'hover:text-amber-950');

        let url;
        try {
            url = new URL(link.href, window.location.href);
        } catch {
            link.removeAttribute('href');
            link.removeAttribute('target');
            link.removeAttribute('rel');

            return;
        }

        if (url.origin !== window.location.origin && ['http:', 'https:'].includes(url.protocol)) {
            link.setAttribute('target', '_blank');
            link.setAttribute('rel', 'noopener noreferrer');

            return;
        }

        link.removeAttribute('target');
        link.removeAttribute('rel');
    });

    return template.innerHTML;
};

const initialState = () => ({
    isOpen: false,
    mode: 'fullscreen',
    position: null,
    size: null,
    turns: [welcomeTurn()],
    pending: null,
});

const readState = () => {
    try {
        const stored = sessionStorage.getItem(STORAGE_KEY);

        if (! stored) {
            return initialState();
        }

        const parsed = JSON.parse(stored);

        if (! parsed || typeof parsed !== 'object') {
            return initialState();
        }

        const turns = Array.isArray(parsed.turns)
            ? parsed.turns
                .filter((turn) => turn && ['user', 'model', 'error'].includes(turn.role) && typeof turn.text === 'string')
                .slice(-MAX_STORED_TURNS)
                .map((turn) => ({
                    role: turn.role,
                    text: turn.text.slice(0, MAX_MESSAGE_LENGTH * 4),
                    status: turn.role === 'user' && ['pending', 'failed'].includes(turn.status)
                        ? turn.status
                        : 'complete',
                }))
            : [];

        if (turns.length === 0) {
            turns.push(welcomeTurn());
        }
        const pending = parsed.pending
            && typeof parsed.pending.message === 'string'
            && Array.isArray(parsed.pending.history)
            ? {
                message: parsed.pending.message.slice(0, MAX_MESSAGE_LENGTH),
                history: parsed.pending.history
                    .filter((turn) => turn && ['user', 'model'].includes(turn.role) && typeof turn.text === 'string')
                    .slice(-MAX_HISTORY)
                    .map((turn) => ({ role: turn.role, text: turn.text.slice(0, MAX_MESSAGE_LENGTH) })),
            }
            : null;
        const position = parsed.position
            && Number.isFinite(parsed.position.left)
            && Number.isFinite(parsed.position.top)
            ? { left: parsed.position.left, top: parsed.position.top }
            : null;
        const size = parsed.size
            && Number.isFinite(parsed.size.width)
            && parsed.size.width > 0
            && Number.isFinite(parsed.size.height)
            && parsed.size.height > 0
            ? { width: parsed.size.width, height: parsed.size.height }
            : null;

        return {
            isOpen: parsed.isOpen === true,
            mode: parsed.mode === 'popup' ? 'popup' : 'fullscreen',
            position,
            size,
            turns,
            pending,
        };
    } catch (error) {
        console.warn('WayFinder AI: saved chat state could not be restored.', error);

        return initialState();
    }
};

const createBubble = (turn, showQuickReplies = false) => {
    const wrapper = document.createElement('article');
    const isUser = turn.role === 'user';
    const isError = turn.role === 'error';

    wrapper.className = isUser ? 'flex justify-end' : showQuickReplies ? 'flex flex-col items-start' : 'flex justify-start';
    wrapper.setAttribute('aria-label', isUser ? 'Pesan Anda' : isError ? 'Pesan kesalahan' : 'Balasan WayFinder AI');

    const bubble = document.createElement('div');

    if (isUser) {
        bubble.className = 'max-w-[90%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-sm bg-[#92400e] px-4 py-3 text-sm text-white shadow-sm sm:max-w-[80%]';
        bubble.textContent = turn.text;
    } else if (isError) {
        bubble.className = 'max-w-[90%] break-words rounded-2xl rounded-tl-sm border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 shadow-sm sm:max-w-[80%]';
        bubble.textContent = turn.text;
    } else {
        bubble.className = 'prose prose-sm max-w-[90%] break-words rounded-2xl rounded-tl-sm border border-gray-200 bg-white px-4 py-3 text-sm text-gray-800 shadow-sm sm:max-w-[80%]';
        bubble.innerHTML = renderMarkdown(turn.text);
    }

    wrapper.appendChild(bubble);

    if (showQuickReplies) {
        const quickReplies = document.createElement('div');
        quickReplies.className = 'mt-2.5 flex flex-wrap gap-2';
        quickReplies.dataset.quickReplies = '';
        quickReplies.setAttribute('role', 'group');
        quickReplies.setAttribute('aria-label', 'Pertanyaan cepat');

        QUICK_REPLIES.forEach((question) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'cursor-pointer rounded-full border border-stone-200 bg-stone-50 px-3.5 py-1.5 text-xs text-gray-800 transition hover:border-stone-300 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#92400e]';
            button.dataset.quickReply = question;
            button.textContent = question;
            quickReplies.appendChild(button);
        });

        wrapper.appendChild(quickReplies);
    }

    return wrapper;
};

const initChatbot = () => {
    const dialog = document.getElementById('wayfinder-chatbot');
    const openButton = document.getElementById('btn-chatbot');
    const closeButton = document.getElementById('btn-close-chatbot');
    const resizeButton = document.getElementById('btn-resize-chatbot');
    const resizeHandle = document.getElementById('chatbot-resize-handle');
    const header = document.getElementById('chatbot-header');
    const conversation = document.getElementById('chatbot-conversation');
    const messages = document.getElementById('chat-messages');
    const messageList = document.getElementById('chat-message-list');
    const loading = document.getElementById('chatbot-loading');
    const form = document.getElementById('chat-form');
    const input = document.getElementById('chat-input');
    const sendButton = document.getElementById('btn-send-chat');
    const status = document.getElementById('chatbot-status');
    const chatUrl = dialog?.dataset.chatUrl;

    if (! dialog || ! openButton || ! closeButton || ! resizeButton || ! resizeHandle || ! header || ! conversation
        || ! messages || ! messageList || ! loading || ! form || ! input || ! sendButton || ! chatUrl) {
        return;
    }

    const state = readState();
    let activeRequest = false;
    let lastFocusedElement = null;
    let dragState = null;
    let dragFrame = 0;
    let pendingPosition = null;
    let resizeState = null;
    let resizeFrame = 0;
    let pendingSize = null;

    const persist = () => {
        try {
            state.turns = state.turns.slice(-MAX_STORED_TURNS);
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (error) {
            console.warn('WayFinder AI: chat state could not be saved for this tab.', error);
        }
    };

    const completedHistory = () => {
        const completedTurns = [];
        let pendingUser = null;

        state.turns.forEach((turn) => {
            if (turn.role === 'user' && turn.status === 'complete') {
                pendingUser = turn;

                return;
            }

            if (turn.role === 'model' && pendingUser) {
                completedTurns.push(
                    { role: 'user', text: pendingUser.text },
                    { role: 'model', text: turn.text },
                );
                pendingUser = null;

                return;
            }

            if (turn.role === 'error') {
                pendingUser = null;
            }
        });

        const history = completedTurns.slice(-MAX_HISTORY);

        while (history[0]?.role === 'model') {
            history.shift();
        }

        return history;
    };

    const scrollToLatest = () => {
        messages.scrollTop = messages.scrollHeight;
    };

    const renderTurns = () => {
        const showQuickReplies = state.turns.length === 1
            && state.turns[0].role === 'model'
            && state.turns[0].text === GREETING;

        messageList.replaceChildren(...state.turns.map((turn, index) => createBubble(
            turn,
            showQuickReplies && index === 0,
        )));
        scrollToLatest();
    };

    const clampPosition = (left, top) => ({
        left: Math.min(Math.max(0, left), Math.max(0, window.innerWidth - dialog.offsetWidth)),
        top: Math.min(Math.max(0, top), Math.max(0, window.innerHeight - dialog.offsetHeight)),
    });

    const popupSizeLimits = () => ({
        width: Math.max(1, window.innerWidth - (state.position ? state.position.left : 32)),
        height: Math.max(1, window.innerHeight - (state.position ? state.position.top : 32)),
    });

    const clampSize = (width, height) => {
        const minWidth = 320;
        const maxWidth = Math.min(680, window.innerWidth * 0.9);
        const minHeight = 380;
        const maxHeight = window.innerHeight * 0.85;

        return {
            width: Math.min(Math.max(width, minWidth), maxWidth),
            height: Math.min(Math.max(height, minHeight), maxHeight),
        };
    };

    const updatePopupSizeConstraints = () => {
        const limits = popupSizeLimits();

        dialog.style.minWidth = `${Math.min(280, limits.width)}px`;
        dialog.style.minHeight = `${Math.min(360, limits.height)}px`;
        dialog.style.maxWidth = `${limits.width}px`;
        dialog.style.maxHeight = `${limits.height}px`;
    };

    const applyPopupSize = (width, height, anchorRight, anchorBottom) => {
        const newSize = clampSize(width, height);

        // If anchor points (right edge, bottom edge) are provided, adjust left/top
        // so the right and bottom edges stay fixed while left-top corner moves.
        if (anchorRight !== undefined && anchorBottom !== undefined && state.position) {
            const newLeft = anchorRight - newSize.width;
            const newTop = anchorBottom - newSize.height;
            state.position = clampPosition(newLeft, newTop);
            dialog.style.left = `${state.position.left}px`;
            dialog.style.top = `${state.position.top}px`;
        }

        state.size = newSize;
        dialog.style.width = `${state.size.width}px`;
        dialog.style.height = `${state.size.height}px`;

        // Only clamp position if no anchor was provided (anchor already set exact position)
        if (anchorRight === undefined && state.position) {
            state.position = clampPosition(state.position.left, state.position.top);
            dialog.style.left = `${state.position.left}px`;
            dialog.style.top = `${state.position.top}px`;
        }

        updatePopupSizeConstraints();
    };

    const updateShell = () => {
        const isPopup = state.mode === 'popup';

        dialog.classList.toggle('chatbot--popup', isPopup);
        dialog.classList.toggle('inset-0', ! isPopup);
        dialog.classList.toggle('w-screen', ! isPopup);
        dialog.classList.toggle('h-[100dvh]', ! isPopup);
        dialog.classList.toggle('bottom-4', isPopup);
        dialog.classList.toggle('right-4', isPopup);
        dialog.classList.toggle('sm:bottom-5', isPopup);
        dialog.classList.toggle('sm:right-5', isPopup);
        dialog.classList.toggle('w-[calc(100vw-2rem)]', isPopup);
        dialog.classList.toggle('sm:w-[min(420px,calc(100vw-2rem))]', isPopup);
        dialog.classList.toggle('h-[min(650px,calc(100dvh-2rem))]', isPopup);
        dialog.classList.toggle('rounded-2xl', isPopup);
        dialog.classList.toggle('border', isPopup);
        dialog.classList.toggle('border-gray-200', isPopup);
        document.body.classList.toggle('overflow-hidden', state.isOpen);
        header.classList.toggle('cursor-grab', isPopup);
        header.classList.toggle('cursor-grabbing', isPopup && dragState !== null);
        header.classList.toggle('active:cursor-grabbing', isPopup);
        header.classList.toggle('select-none', isPopup);
        header.classList.toggle('touch-none', isPopup);
        resizeHandle.classList.toggle('hidden', ! isPopup);
        resizeHandle.classList.toggle('flex', isPopup);
        dialog.classList.toggle('hidden', ! state.isOpen);
        dialog.classList.toggle('flex', state.isOpen);
        dialog.setAttribute('aria-hidden', String(! state.isOpen));
        openButton.setAttribute('aria-expanded', String(state.isOpen));
        resizeButton.setAttribute('aria-label', isPopup ? 'Buka layar penuh' : 'Jadikan jendela mini');
        resizeButton.setAttribute('title', isPopup ? 'Buka layar penuh' : 'Jadikan jendela mini');
        resizeButton.innerHTML = isPopup
            ? '<svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 3H5a2 2 0 00-2 2v3m13-5h3a2 2 0 012 2v3M3 16v3a2 2 0 002 2h3m8 0h3a2 2 0 002-2v-3"/></svg>'
            : '<svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 12h14"/></svg>';

        if (isPopup && state.position) {
            state.position = clampPosition(state.position.left, state.position.top);
            dialog.style.left = `${state.position.left}px`;
            dialog.style.top = `${state.position.top}px`;
            dialog.style.right = 'auto';
            dialog.style.bottom = 'auto';
        } else {
            dialog.style.left = '';
            dialog.style.top = '';
            dialog.style.right = '';
            dialog.style.bottom = '';
        }

        if (isPopup) {
            updatePopupSizeConstraints();

            if (state.size) {
                applyPopupSize(state.size.width, state.size.height);
            } else {
                dialog.style.width = '';
                dialog.style.height = '';
            }
        } else {
            dialog.style.width = '';
            dialog.style.height = '';
            dialog.style.minWidth = '';
            dialog.style.minHeight = '';
            dialog.style.maxWidth = '';
            dialog.style.maxHeight = '';
        }
    };

    const updateLayout = () => {
        loading.classList.toggle('hidden', ! state.pending);
        loading.setAttribute('aria-hidden', String(! state.pending));
        renderTurns();
        syncSendState();
    };

    const syncSendState = () => {
        sendButton.disabled = activeRequest || input.value.trim() === '';
        input.style.height = 'auto';
        input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
        input.style.overflowY = input.scrollHeight > 160 ? 'auto' : 'hidden';
    };

    const setStatus = (message) => {
        if (status) {
            status.textContent = message;
        }
    };

    const openDialog = () => {
        lastFocusedElement = document.activeElement;
        state.isOpen = true;
        state.mode = 'popup';
        updateShell();
        updateLayout();
        persist();

        window.setTimeout(() => input.focus(), 30);
    };

    const closeDialog = () => {
        state.isOpen = false;
        updateShell();
        persist();

        if (lastFocusedElement instanceof HTMLElement) {
            lastFocusedElement.focus();
        }
    };

    const toggleMode = () => {
        state.mode = state.mode === 'fullscreen' ? 'popup' : 'fullscreen';
        updateShell();
        persist();
    };

    const handleRequestError = (error, requestTimedOut = false) => {
        const message = requestTimedOut || (error instanceof DOMException && error.name === 'AbortError')
            ? 'Permintaan membutuhkan waktu terlalu lama. Periksa koneksi Anda, lalu coba lagi.'
            : error instanceof TypeError
                ? 'Koneksi jaringan terputus. Periksa koneksi Anda, lalu coba lagi.'
                : error instanceof Error && error.message.trim() !== ''
                    ? error.message
                    : 'WayFinder AI sedang tidak dapat menjawab. Silakan coba lagi.';

        state.turns.push({ role: 'error', text: message });
        setStatus('WayFinder AI belum dapat membalas.');
    };

    const sendPendingMessage = async (pending, userTurn) => {
        if (activeRequest) {
            return;
        }

        activeRequest = true;
        let timeoutId = null;
        let requestTimedOut = false;

        try {
            state.pending = pending;
            loading.classList.remove('hidden');
            loading.setAttribute('aria-hidden', 'false');
            syncSendState();
            persist();
            setStatus('WayFinder AI sedang memproses data.');
            updateLayout();
            scrollToLatest();

            const controller = new AbortController();
            // Batasi waktu tunggu agar antarmuka tidak tertahan saat koneksi lambat.
            timeoutId = window.setTimeout(() => {
                requestTimedOut = true;
                controller.abort();
            }, 25000);

            // Pesan dikirim ke backend; pemanggilan Gemini dan fallback ditangani di server.
            const response = await fetch(chatUrl, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken(),
                    'X-Requested-With': 'XMLHttpRequest',
                },
                signal: controller.signal,
                body: JSON.stringify({
                    message: pending.message,
                    history: pending.history,
                }),
            });

            if (response.status === 419) {
                throw new Error('Sesi halaman telah diperbarui, silakan muat ulang halaman lalu kirim pesan kembali.');
            }

            let payload;

            try {
                payload = await response.json();
            } catch (error) {
                throw new Error('Respons WayFinder AI tidak dapat dibaca. Silakan coba lagi.', { cause: error });
            }

            if (! payload || typeof payload !== 'object' || Array.isArray(payload)) {
                throw new Error('Respons WayFinder AI tidak valid. Silakan coba lagi.');
            }

            if (! response.ok) {
                const errorMessage = typeof payload.reply === 'string' && payload.reply !== ''
                    ? payload.reply
                    : 'WayFinder AI sedang tidak dapat menjawab. Silakan coba lagi.';

                throw new Error(errorMessage);
            }

            if (typeof payload.reply !== 'string' || payload.reply.trim() === '') {
                throw new Error('WayFinder AI belum memberikan jawaban. Silakan coba lagi.');
            }

            userTurn.status = 'complete';
            state.turns.push({ role: 'model', text: payload.reply });
            setStatus('WayFinder AI telah membalas.');
        } catch (error) {
            userTurn.status = 'failed';
            handleRequestError(error, requestTimedOut);
        } finally {
            state.pending = null;
            activeRequest = false;
            loading.classList.add('hidden');
            loading.setAttribute('aria-hidden', 'true');
            sendButton.disabled = input.value.trim() === '';
            if (timeoutId !== null) {
                window.clearTimeout(timeoutId);
            }
            persist();
            updateLayout();
            syncSendState();
            input.focus();
        }
    };

    const sendMessage = async () => {
        const message = input.value.trim();

        if (message === '' || activeRequest) {
            return;
        }

        if (message.length > MAX_MESSAGE_LENGTH) {
            state.turns.push({
                role: 'error',
                text: `Pesan maksimal ${MAX_MESSAGE_LENGTH} karakter.`,
            });
            updateLayout();

            return;
        }

        const pending = {
            message,
            history: completedHistory(),
        };
        const userTurn = { role: 'user', text: message, status: 'pending' };

        state.turns.push(userTurn);
        input.value = '';
        await sendPendingMessage(pending, userTurn);
    };

    messageList.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-quick-reply]');

        if (! button || activeRequest || ! messageList.contains(button)) {
            return;
        }

        const message = button.dataset.quickReply?.trim();

        if (! message) {
            return;
        }

        button.closest('[data-quick-replies]')?.remove();
        input.value = message;
        syncSendState();
        void sendMessage();
    });

    const focusableElements = () => Array.from(
        dialog.querySelectorAll('button:not(:disabled), textarea, [href], [tabindex]:not([tabindex="-1"])'),
    ).filter((element) => element.offsetParent !== null);

    form.addEventListener('submit', (event) => {
        event.preventDefault();
        void sendMessage();
    });

    input.addEventListener('input', syncSendState);
    input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && ! event.shiftKey) {
            event.preventDefault();
            void sendMessage();
        }
    });

    openButton.addEventListener('click', () => {
        if (state.isOpen) {
            closeDialog();

            return;
        }

        openDialog();
    });
    closeButton.addEventListener('click', closeDialog);
    resizeButton.addEventListener('click', toggleMode);

    dialog.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            closeDialog();

            return;
        }

        if (event.key !== 'Tab') {
            return;
        }

        const focusable = focusableElements();

        if (focusable.length === 0) {
            return;
        }

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (! event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    });

    header.addEventListener('pointerdown', (event) => {
        if (! state.isOpen || state.mode !== 'popup' || event.button !== 0 || event.target.closest('button')) {
            return;
        }

        const rect = dialog.getBoundingClientRect();
        dragState = {
            pointerId: event.pointerId,
            offsetX: event.clientX - rect.left,
            offsetY: event.clientY - rect.top,
        };
        header.classList.add('cursor-grabbing');
        header.setPointerCapture(event.pointerId);
    });

    const applyDragPosition = () => {
        dragFrame = 0;

        if (! pendingPosition || state.mode !== 'popup') {
            pendingPosition = null;

            return;
        }

        state.position = clampPosition(pendingPosition.left, pendingPosition.top);
        pendingPosition = null;
        dialog.style.left = `${state.position.left}px`;
        dialog.style.top = `${state.position.top}px`;
        dialog.style.right = 'auto';
        dialog.style.bottom = 'auto';
        updatePopupSizeConstraints();

        if (state.size) {
            applyPopupSize(state.size.width, state.size.height);
        }
    };

    header.addEventListener('pointermove', (event) => {
        if (! dragState || event.pointerId !== dragState.pointerId) {
            return;
        }

        pendingPosition = {
            left: event.clientX - dragState.offsetX,
            top: event.clientY - dragState.offsetY,
        };

        if (! dragFrame) {
            dragFrame = window.requestAnimationFrame(applyDragPosition);
        }
    });

    const endDrag = (event) => {
        if (! dragState || event.pointerId !== dragState.pointerId) {
            return;
        }

        if (dragFrame) {
            window.cancelAnimationFrame(dragFrame);
            applyDragPosition();
        }

        dragState = null;
        header.classList.remove('cursor-grabbing');
        persist();

        if (header.hasPointerCapture(event.pointerId)) {
            header.releasePointerCapture(event.pointerId);
        }
    };

    header.addEventListener('pointerup', endDrag);
    header.addEventListener('pointercancel', endDrag);
    header.addEventListener('lostpointercapture', endDrag);

    const applyResize = () => {
        resizeFrame = 0;

        if (! pendingSize || state.mode !== 'popup') {
            pendingSize = null;

            return;
        }

        // Resize from top-left corner: right and bottom edges stay fixed.
        // anchorRight and anchorBottom are the fixed right/bottom edges in viewport coords.
        applyPopupSize(pendingSize.width, pendingSize.height, pendingSize.anchorRight, pendingSize.anchorBottom);
        pendingSize = null;
    };

    resizeHandle.addEventListener('pointerdown', (event) => {
        if (! state.isOpen || state.mode !== 'popup' || event.button !== 0) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();
        const rect = dialog.getBoundingClientRect();
        resizeState = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            width: rect.width,
            height: rect.height,
            // Lock the right and bottom edges in viewport coordinates
            anchorRight: rect.right,
            anchorBottom: rect.bottom,
        };
        resizeHandle.setPointerCapture(event.pointerId);
    });

    resizeHandle.addEventListener('pointermove', (event) => {
        if (! resizeState || event.pointerId !== resizeState.pointerId) {
            return;
        }

        // Dragging top-left handle to the left/up → grow; to the right/down → shrink.
        const deltaX = resizeState.startX - event.clientX;
        const deltaY = resizeState.startY - event.clientY;

        pendingSize = {
            width: resizeState.width + deltaX,
            height: resizeState.height + deltaY,
            anchorRight: resizeState.anchorRight,
            anchorBottom: resizeState.anchorBottom,
        };

        if (! resizeFrame) {
            resizeFrame = window.requestAnimationFrame(applyResize);
        }
    });

    const endResize = (event) => {
        if (! resizeState || event.pointerId !== resizeState.pointerId) {
            return;
        }

        if (resizeFrame) {
            window.cancelAnimationFrame(resizeFrame);
            applyResize();
        }

        resizeState = null;
        persist();

        if (resizeHandle.hasPointerCapture(event.pointerId)) {
            resizeHandle.releasePointerCapture(event.pointerId);
        }
    };

    resizeHandle.addEventListener('pointerup', endResize);
    resizeHandle.addEventListener('pointercancel', endResize);
    resizeHandle.addEventListener('lostpointercapture', endResize);
    resizeHandle.addEventListener('keydown', (event) => {
        if (state.mode !== 'popup' || ! ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
            return;
        }

        event.preventDefault();
        const rect = dialog.getBoundingClientRect();
        applyPopupSize(
            dialog.offsetWidth + (event.key === 'ArrowLeft' ? 16 : event.key === 'ArrowRight' ? -16 : 0),
            dialog.offsetHeight + (event.key === 'ArrowUp' ? 16 : event.key === 'ArrowDown' ? -16 : 0),
            rect.right,
            rect.bottom,
        );
        persist();
    });

    const clampPopupToViewport = () => {
        if (state.mode !== 'popup') {
            return;
        }

        if (state.position) {
            state.position = clampPosition(state.position.left, state.position.top);
            dialog.style.left = `${state.position.left}px`;
            dialog.style.top = `${state.position.top}px`;
        }

        if (state.size) {
            applyPopupSize(state.size.width, state.size.height);
        } else {
            updatePopupSizeConstraints();
        }

        persist();
    };

    window.addEventListener('resize', clampPopupToViewport);
    window.visualViewport?.addEventListener('resize', clampPopupToViewport);

    updateShell();
    updateLayout();

    if (state.pending) {
        const pendingTurn = [...state.turns].reverse().find(
            (turn) => turn.role === 'user' && turn.status === 'pending' && turn.text === state.pending.message,
        );

        if (pendingTurn) {
            void sendPendingMessage(state.pending, pendingTurn);
        } else {
            state.pending = null;
            persist();
        }
    }
};

export const initChatbotWidget = () => {
    initChatbot();
};
