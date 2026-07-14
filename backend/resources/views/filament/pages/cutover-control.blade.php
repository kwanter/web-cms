<x-filament-panels::page
    data-cutover-action-activate="activate"
    data-cutover-action-cutover="cutover"
    data-cutover-action-rollback="rollback"
    data-cutover-endpoint-issue="{{ route('admin.cutover.issue') }}"
    data-cutover-endpoint-activate="{{ route('admin.cutover.activate') }}"
    data-cutover-endpoint-cutover="{{ route('admin.cutover.cutover') }}"
    data-cutover-endpoint-rollback="{{ route('admin.cutover.rollback') }}"
    data-cutover-endpoint-resume="{{ route('admin.cutover.resume') }}"
    data-cutover-wait-state-frontend_stop="awaiting_frontend_stop"
    data-cutover-wait-state-node_restart="awaiting_node_restart"
>
    @if ($lastResult)
        <x-filament::section>
            <x-slot name="heading">Last Result</x-slot>
            <p class="text-sm">{{ $lastResult }}</p>
        </x-filament::section>
    @endif

    {{--
        Pure route-driven UI. NO phrase in Livewire public $data — the phrase
        lives only in a plain DOM <input>, read once per fetch, and cleared
        synchronously before the network call and in every error/finally path.
        The nonce reveal is also plain DOM state, cleared on dismiss, submit,
        timer expiry, beforeunload, and Livewire navigation.
    --}}
    <div
        x-data="cutoverControl()"
        x-init="init()"
        x-on:beforeunload.window="clearAll()"
        x-on:navigate.window="clearAll()"
        @keydown.window.escape="clearAll()"
    >
        {{-- Operator-facing instructions for the combined cutover lifecycle. --}}
        <x-filament::section>
            <x-slot name="heading">Combined Cutover Lifecycle</x-slot>
            <ol class="text-sm space-y-1 list-decimal list-inside">
                <li>
                    Issue the <code>cutover</code> nonce. The page displays the
                    exact phrase <code>NODE UP CUTOVER &lt;version&gt; &lt;frontend_build&gt; &lt;backend_checksum_short&gt; &lt;nonce&gt;</code>
                    bound to the staged frontend build and backend commit/checksum. Node must be <strong>UP</strong> at this point.
                </li>
                <li>
                    Submit the phrase (Node UP). The system transitions to
                    <code>awaiting_frontend_stop</code>. Operator stops the Node process between windows.
                </li>
                <li>
                    Resume the claimed cutover (Node stopped). The system
                    promotes the staged frontend, restarts the backend, and
                    reaches <code>awaiting_node_restart</code>.
                </li>
                <li>
                    Operator starts the Node process. Resume again to run the
                    verify leg and reach <code>completed</code>. The same
                    consumed claim is reused across every leg.
                </li>
            </ol>
        </x-filament::section>

        {{-- One-time nonce reveal (plain DOM state, never in Livewire) --}}
        <template x-if="nonce">
            <x-filament::section>
                <x-slot name="heading">Cutover Nonce (shown once — copy now)</x-slot>
                <div class="rounded-lg bg-amber-50 dark:bg-amber-900/20 p-4 border border-amber-200 dark:border-amber-800">
                    <p class="text-sm font-semibold text-amber-800 dark:text-amber-200 mb-1">
                        Generation <span x-text="generation"></span> · Expires at <span x-text="expiresAt"></span>
                    </p>
                    <p class="text-sm text-amber-700 dark:text-amber-300 mb-2">
                        Type this complete phrase to confirm:
                    </p>
                    <code class="text-lg font-mono break-all select-all block p-3 bg-white dark:bg-gray-800 rounded border">
                        <span x-text="phrasePrefix"></span> <span x-text="nonce"></span>
                    </code>
                    <button
                        type="button"
                        class="mt-2 text-xs text-amber-600 dark:text-amber-400 underline"
                        x-on:click="clearNonce()"
                    >Dismiss (clears nonce from display)</button>
                </div>
            </x-filament::section>
        </template>

        {{-- Form fields. update_id and action are in Livewire state (non-secret). --}}
        {{ $this->form }}

        {{-- Plain DOM phrase input. NEVER bound to Livewire. Read once per fetch, cleared synchronously. --}}
        <div class="mt-4">
            <label class="text-sm font-medium text-gray-700 dark:text-gray-300 block mb-1">
                Confirmation Phrase
            </label>
            <textarea
                data-phrase-input
                rows="2"
                autocomplete="off"
                spellcheck="false"
                class="block w-full rounded-lg border border-gray-300 dark:border-gray-700 dark:bg-gray-800 p-2 text-sm font-mono"
                placeholder="NODE UP CUTOVER 6.0.0 build-id ABCDEFGHIJKLMNOPQRSTUVWXYZ"
            ></textarea>
            <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Type the complete phrase shown after issue. It is sent in one request and cleared from the page immediately.
            </p>
        </div>

        <div class="flex flex-wrap gap-3 mt-4">
            <x-filament::button color="warning" x-bind:disabled="issueLoading" x-on:click="issue()">
                <span x-show="!issueLoading">Issue / Reissue Nonce</span>
                <span x-show="issueLoading">Issuing…</span>
            </x-filament::button>

            <x-filament::button color="success" x-bind:disabled="submitLoading" x-on:click="submit()">
                <span x-show="!submitLoading">Submit Confirmation</span>
                <span x-show="submitLoading">Submitting…</span>
            </x-filament::button>

            <x-filament::button color="gray" x-bind:disabled="resumeLoading" x-on:click="resume()">
                <span x-show="!resumeLoading">Resume Claimed Operation</span>
                <span x-show="resumeLoading">Resuming…</span>
            </x-filament::button>
        </div>
    </div>

    <script>
        function cutoverControl() {
            const endpoints = @json($this->getEndpoints());
            return {
                nonce: null,
                phrasePrefix: null,
                expiresAt: null,
                generation: null,
                issueLoading: false,
                submitLoading: false,
                resumeLoading: false,
                expiryTimer: null,

                init() {
                    // Watch the Alpine phrase input to ensure it never mirrors
                    // into Livewire state. (The phrase input below is plain DOM.)
                },

                csrfToken() {
                    return document.querySelector('meta[name=csrf-token]')?.content || '{{ csrf_token() }}';
                },

                formData() {
                    return this.$wire.data || {};
                },

                phraseInput() {
                    return this.$el.querySelector('[data-phrase-input]') || { value: '' };
                },

                clearNonce() {
                    this.nonce = null;
                    this.phrasePrefix = null;
                    this.expiresAt = null;
                    this.generation = null;
                    if (this.expiryTimer) { clearTimeout(this.expiryTimer); this.expiryTimer = null; }
                },

                clearAll() {
                    this.clearNonce();
                    // Clear the phrase from the DOM synchronously.
                    const input = this.phraseInput();
                    if (input) { input.value = ''; }
                },

                armExpiry(expiresAtIso) {
                    if (this.expiryTimer) { clearTimeout(this.expiryTimer); this.expiryTimer = null; }
                    const ms = new Date(expiresAtIso).getTime() - Date.now();
                    if (ms > 0) {
                        this.expiryTimer = setTimeout(() => this.clearNonce(), ms);
                    }
                },

                submitUrl(action) {
                    if (action === 'rollback') {
                        return endpoints.endpoints.rollback;
                    }
                    if (action === 'cutover') {
                        return endpoints.endpoints.cutover;
                    }
                    return endpoints.endpoints.activate;
                },

                async issue() {
                    this.issueLoading = true;
                    this.clearNonce();
                    const data = this.formData();
                    try {
                        const r = await fetch(endpoints.endpoints.issue, {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'Accept': 'application/json',
                                'X-CSRF-TOKEN': this.csrfToken(),
                            },
                            body: JSON.stringify({
                                update_id: data.update_id || '',
                                action: data.action || 'activate',
                            }),
                        });
                        const d = await r.json();
                        if (r.ok && d.plaintext) {
                            this.nonce = d.plaintext;
                            this.phrasePrefix = d.phrase_prefix;
                            this.expiresAt = d.expires_at;
                            this.generation = d.generation;
                            this.armExpiry(d.expires_at);
                            this.$wire.lastResult = 'Nonce issued (generation ' + d.generation + '). Copy it from the one-time reveal.';
                        } else {
                            this.$wire.lastResult = 'Issue failed: ' + (d.error || 'Unknown error');
                        }
                    } catch (e) {
                        this.$wire.lastResult = 'Issue request failed: ' + e.message;
                    } finally {
                        this.issueLoading = false;
                    }
                },

                async submit() {
                    this.submitLoading = true;
                    this.clearNonce();
                    const data = this.formData();
                    const action = data.action || 'activate';
                    if (!endpoints.actions.includes(action)) {
                        this.$wire.lastResult = 'Submit failed: unsupported action "' + action + '".';
                        this.submitLoading = false;
                        return;
                    }
                    // Read the phrase from the plain DOM input ONCE.
                    const phraseInput = this.phraseInput();
                    const phrase = phraseInput.value;
                    const updateId = data.update_id || '';
                    // Clear the phrase from the DOM synchronously BEFORE the network call.
                    phraseInput.value = '';
                    const url = this.submitUrl(action);
                    try {
                        const r = await fetch(url, {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'Accept': 'application/json',
                                'X-CSRF-TOKEN': this.csrfToken(),
                            },
                            body: JSON.stringify({ update_id: updateId, phrase: phrase }),
                        });
                        const d = await r.json();
                        if (r.ok) {
                            this.$wire.lastResult = (d.action || action).charAt(0).toUpperCase() + (d.action || action).slice(1) + ' succeeded. Status: ' + (d.status || 'unknown');
                        } else {
                            this.$wire.lastResult = 'Submit failed: ' + (d.error || 'Unknown error');
                        }
                    } catch (e) {
                        this.$wire.lastResult = 'Submit request failed: ' + e.message;
                    } finally {
                        // Ensure phrase is cleared in the finally path too.
                        phraseInput.value = '';
                        this.submitLoading = false;
                    }
                },

                async resume() {
                    this.resumeLoading = true;
                    const data = this.formData();
                    const phraseInput = this.phraseInput();
                    const phrase = phraseInput.value;
                    const updateId = data.update_id || '';
                    // Clear the phrase from the DOM synchronously.
                    phraseInput.value = '';
                    try {
                        const r = await fetch(endpoints.endpoints.resume, {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'Accept': 'application/json',
                                'X-CSRF-TOKEN': this.csrfToken(),
                            },
                            body: JSON.stringify({ update_id: updateId, phrase: phrase }),
                        });
                        const d = await r.json();
                        if (r.ok) {
                            this.$wire.lastResult = 'Resumed. Status: ' + (d.status || 'unknown');
                        } else {
                            this.$wire.lastResult = 'Resume failed: ' + (d.error || 'Unknown error');
                        }
                    } catch (e) {
                        this.$wire.lastResult = 'Resume request failed: ' + e.message;
                    } finally {
                        phraseInput.value = '';
                        this.resumeLoading = false;
                    }
                },
            };
        }
    </script>
</x-filament-panels::page>