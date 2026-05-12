document.addEventListener('DOMContentLoaded', () => {
    const urlList = document.getElementById('url-list');
    const addUrlBtn = document.getElementById('add-url-btn');
    const fetchBtn = document.getElementById('fetch-btn');
    const generateBtn = document.getElementById('generate-btn');

    const proxiesSection = document.getElementById('proxies-section');
    const proxiesContainer = document.getElementById('proxies-container');
    const viewCardBtn = document.getElementById('view-card-btn');
    const viewListBtn = document.getElementById('view-list-btn');

    const groupsSection = document.getElementById('groups-section');
    const groupsContainer = document.getElementById('groups-container');
    const addGroupBtn = document.getElementById('add-group-btn');

    const rulesSection = document.getElementById('rules-section');
    const rulesContainer = document.getElementById('rules-container');
    const addRuleBtn = document.getElementById('add-rule-btn');

    const modal = document.getElementById('result-modal');
    const closeModalBtn = document.getElementById('close-modal');
    const copyConfigBtn = document.getElementById('copy-config');
    const downloadConfigBtn = document.getElementById('download-config');
    const resultYaml = document.getElementById('result-yaml');

    let state = {
        proxies: [],
        proxyGroups: [],
        disabledProxies: new Set(),
        customRules: [],
        customYaml: null
    };

    // --- Global Toast Utility ---
    window.showToast = (message, isError = false) => {
        const toast = document.getElementById('toast');
        if (!toast) return;
        toast.textContent = message;
        if (isError) toast.classList.add('error');
        else toast.classList.remove('error');

        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 3000);
    };

    // --- Server Profile Management ---
    const loadProfiles = async () => {
        try {
            const res = await fetch(window.BASE_URL + 'api/profiles');
            const data = await res.json();
            profiles = data;
            updateProfileSelect();

            // Auto load profile if URL param exists
            const urlParams = new URLSearchParams(window.location.search);
            const profileParam = urlParams.get('profile');
            if (profileParam && profiles[profileParam]) {
                document.getElementById('profile-select').value = profileParam;
                document.getElementById('load-profile-btn').click();
            }
        } catch (e) { console.error("Failed to load profiles"); }
    };

    let profiles = {};
    loadProfiles();

    const updateProfileSelect = () => {
        const select = document.getElementById('profile-select');
        select.innerHTML = '<option value="">-- Load Profile --</option>';
        Object.keys(profiles).forEach(pName => {
            const opt = document.createElement('option');
            opt.value = pName;
            opt.textContent = pName;
            select.appendChild(opt);
        });
    };

    const syncRulesState = () => {
        if (typeof isRulesTextView !== 'undefined' && isRulesTextView) {
            const rulesTextareaBulk = document.getElementById('rules-textarea-bulk');
            const lines = rulesTextareaBulk.value.split('\n').filter(r => r.trim() !== '');
            state.customRules = lines.map(parseRule);
        }
    };

    document.getElementById('save-profile-btn').addEventListener('click', async () => {
        const name = document.getElementById('profile-name').value.trim();
        if (!name) return showToast('Please enter a profile name', true);

        syncRulesState();

        const urls = Array.from(document.querySelectorAll('.sub-url')).map(i => i.value).filter(v => v);

        const payload = {
            name: name,
            urls: urls,
            rules: state.customRules.map(stringifyRule).filter(r => r.trim() !== ''),
            proxy_groups: state.proxyGroups,
            disabled_proxies: Array.from(state.disabledProxies),
            proxies: state.proxies,
            custom_yaml: state.customYaml || null
        };

        try {
            const res = await fetch(window.BASE_URL + 'api/profiles', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if (res.ok) {
                profiles[name] = payload;
                updateProfileSelect();
                showToast(`Profile "${name}" saved to server!`);

                // Show subscription link
                const subLinkContainer = document.getElementById('sub-link-container');
                const subUrlOutput = document.getElementById('sub-url-output');
                subLinkContainer.style.display = 'block';
                subUrlOutput.value = window.location.origin + window.BASE_URL + 'sub/' + encodeURIComponent(name);
            }
        } catch (e) { showToast("Failed to save profile", true); }
    });

    document.getElementById('load-profile-btn').addEventListener('click', () => {
        const name = document.getElementById('profile-select').value;
        if (!name || !profiles[name]) return;

        const p = profiles[name];

        // Load URLs
        urlList.innerHTML = '';
        if (p.urls && p.urls.length > 0) {
            p.urls.forEach((url, i) => {
                const div = document.createElement('div');
                div.className = 'input-group';
                div.innerHTML = `
                    <input type="url" placeholder="https://example.com/subscribe" class="sub-url" value="${url}">
                    <button class="danger icon-btn remove-url" title="Remove" ${i === 0 ? 'style="display:none;"' : ''}>
                        <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                    </button>
                `;
                urlList.appendChild(div);
                div.querySelector('.remove-url').addEventListener('click', () => div.remove());
            });
        } else {
            addUrlBtn.click(); // Add empty
        }

        // Load Rules
        const loadedRules = p.rules || [];
        state.customRules = Array.isArray(loadedRules) ? loadedRules.map(parseRule) : loadedRules.split('\n').filter(r => r).map(parseRule);

        if (typeof isRulesTextView !== 'undefined' && isRulesTextView) {
            document.getElementById('rules-textarea-bulk').value = state.customRules.map(stringifyRule).join('\n');
        }

        // Load Groups and Disabled state
        state.proxyGroups = p.proxy_groups || [];
        state.disabledProxies = new Set(p.disabled_proxies || []);
        state.proxies = p.proxies || [];
        state.customYaml = p.custom_yaml || null;

        document.getElementById('profile-name').value = name;

        // Show subscription link
        const subLinkContainer = document.getElementById('sub-link-container');
        const subUrlOutput = document.getElementById('sub-url-output');
        subLinkContainer.style.display = 'block';
        subUrlOutput.value = window.location.origin + window.BASE_URL + 'sub/' + encodeURIComponent(name);

        if (state.proxies.length > 0) {
            proxiesSection.style.display = 'block';
            renderProxies();
        } else {
            proxiesContainer.innerHTML = '';
            proxiesSection.style.display = 'none';
        }

        renderGroups();
        renderRules();
        groupsSection.style.display = 'block';
        rulesSection.style.display = 'block';

        showToast(`Profile "${name}" loaded directly from cache!`);
    });

    document.getElementById('copy-sub-url').addEventListener('click', () => {
        const output = document.getElementById('sub-url-output');
        output.select();
        document.execCommand('copy');
        const btn = document.getElementById('copy-sub-url');
        const orig = btn.innerText;
        btn.innerText = 'Copied!';
        setTimeout(() => btn.innerText = orig, 2000);
    });
    // --- End Profile Management ---

    // View Controls
    viewCardBtn.addEventListener('click', () => {
        viewCardBtn.classList.add('active');
        viewCardBtn.classList.remove('secondary');
        viewListBtn.classList.remove('active');
        viewListBtn.classList.add('secondary');
        proxiesContainer.className = 'view-card';
    });

    viewListBtn.addEventListener('click', () => {
        viewListBtn.classList.add('active');
        viewListBtn.classList.remove('secondary');
        viewCardBtn.classList.remove('active');
        viewCardBtn.classList.add('secondary');
        proxiesContainer.className = 'view-list';
    });

    // Add URL input
    addUrlBtn.addEventListener('click', () => {
        const div = document.createElement('div');
        div.className = 'input-group';
        div.innerHTML = `
            <input type="url" placeholder="https://example.com/subscribe" class="sub-url">
            <button class="danger icon-btn remove-url" title="Remove">
                <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
            </button>
        `;
        urlList.appendChild(div);

        div.querySelector('.remove-url').addEventListener('click', () => {
            div.remove();
        });
    });

    // Fetch Subscriptions
    fetchBtn.addEventListener('click', async () => {
        const inputs = document.querySelectorAll('.sub-url');
        const urls = Array.from(inputs).map(input => input.value).filter(val => val.trim() !== '');

        if (urls.length === 0) {
            showToast('Please enter at least one URL', true);
            return;
        }

        fetchBtn.classList.add('loading');
        fetchBtn.disabled = true;

        try {
            const response = await fetch(window.BASE_URL + 'fetch', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ urls })
            });

            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.error || 'Failed to fetch');
            }

            const data = await response.json();
            state.proxies = data.proxies;
            // Removed state.disabledProxies.clear() so loading a profile preserves disabled state

            // Build groups per subscription
            const groupedProxies = {};
            state.proxies.forEach(p => {
                if (!groupedProxies[p._source]) groupedProxies[p._source] = [];
                groupedProxies[p._source].push(p.name);
            });

            // Automatically create groups for subscriptions if they don't exist
            Object.keys(groupedProxies).forEach(subName => {
                if (!state.proxyGroups.some(g => g.name === subName)) {
                    state.proxyGroups.push({
                        name: subName,
                        type: 'select',
                        proxies: groupedProxies[subName]
                    });
                }
            });

            // Default 'PROXY' if none exists
            if (!state.proxyGroups.some(g => g.name === 'PROXY')) {
                state.proxyGroups.unshift({
                    name: 'PROXY',
                    type: 'select',
                    proxies: ['DIRECT', ...Object.keys(groupedProxies)]
                });
            }

            renderProxies();
            renderGroups();

            proxiesSection.style.display = 'block';
            groupsSection.style.display = 'block';
            rulesSection.style.display = 'block';

        } catch (error) {
            showToast(`Error: ${error.message}`, true);
        } finally {
            fetchBtn.classList.remove('loading');
            fetchBtn.disabled = false;
        }
    });

    const renderProxies = () => {
        proxiesContainer.innerHTML = '';

        const grouped = {};
        state.proxies.forEach(p => {
            if (!grouped[p._source]) grouped[p._source] = [];
            grouped[p._source].push(p);
        });

        Object.keys(grouped).forEach(source => {
            const sourceDiv = document.createElement('div');
            sourceDiv.className = 'source-group';
            sourceDiv.innerHTML = `<h3>${source}</h3><div class="proxies-grid"></div>`;
            const grid = sourceDiv.querySelector('.proxies-grid');

            grouped[source].forEach(proxy => {
                const isDisabled = state.disabledProxies.has(proxy.name);
                const div = document.createElement('div');
                div.className = `proxy-item ${isDisabled ? 'disabled' : ''}`;
                div.innerHTML = `
                    <div class="proxy-header">
                        <div class="proxy-name-container">
                            <input type="checkbox" class="proxy-toggle" data-name="${proxy.name}" ${!isDisabled ? 'checked' : ''}>
                            <span class="proxy-name" title="${proxy.name}">${proxy.name}</span>
                        </div>
                        <span class="badge">${proxy.type ? proxy.type.toUpperCase() : 'UNKNOWN'}</span>
                    </div>
                    <div class="proxy-meta">
                        Server: ${proxy.server || 'Unknown'}
                    </div>
                `;
                grid.appendChild(div);

                div.querySelector('.proxy-toggle').addEventListener('change', (e) => {
                    if (e.target.checked) {
                        state.disabledProxies.delete(proxy.name);
                        div.classList.remove('disabled');
                    } else {
                        state.disabledProxies.add(proxy.name);
                        div.classList.add('disabled');
                    }
                });
            });

            proxiesContainer.appendChild(sourceDiv);
        });
    };

    // Event delegation for Group UI to eliminate stuttering
    groupsContainer.addEventListener('click', (e) => {
        const deleteBtn = e.target.closest('.delete-group');
        if (deleteBtn) {
            const idx = parseInt(deleteBtn.getAttribute('data-index'));
            state.proxyGroups.splice(idx, 1);
            renderGroups();
            return;
        }

        if (e.target.classList.contains('select-all-btn')) {
            const idx = e.target.getAttribute('data-index');
            const groupDom = document.getElementById(`group-item-${idx}`);
            const cbs = groupDom.querySelectorAll('.group-proxy-cb');

            state.proxyGroups[idx].proxies = []; // Reset array
            cbs.forEach(cb => {
                cb.checked = true;
                state.proxyGroups[idx].proxies.push(cb.getAttribute('data-name'));
            });
        }
    });

    groupsContainer.addEventListener('change', (e) => {
        if (e.target.classList.contains('group-name-input')) {
            const idx = e.target.getAttribute('data-index');
            const oldName = e.target.getAttribute('data-old-name');
            const newName = e.target.value.trim() || oldName;

            if (newName !== oldName) {
                state.proxyGroups[idx].name = newName;

                // Propagate the rename to all other groups' proxy selection arrays
                state.proxyGroups.forEach(g => {
                    if (g.proxies) {
                        const pIdx = g.proxies.indexOf(oldName);
                        if (pIdx !== -1) {
                            g.proxies[pIdx] = newName;
                        }
                    }
                });
            }
            renderGroups();
            return;
        }

        if (e.target.classList.contains('group-proxy-cb')) {
            const idx = e.target.getAttribute('data-group-index');
            const name = e.target.getAttribute('data-name');
            const proxies = state.proxyGroups[idx].proxies || [];

            if (e.target.checked) {
                if (!proxies.includes(name)) proxies.push(name);
            } else {
                state.proxyGroups[idx].proxies = proxies.filter(p => p !== name);
            }
        }

        if (e.target.classList.contains('group-type')) {
            const idx = e.target.getAttribute('data-index');
            const newType = e.target.value;
            state.proxyGroups[idx].type = newType;

            const intervalContainer = document.getElementById(`interval-container-${idx}`);
            if (intervalContainer) {
                if (['url-test', 'fallback', 'load-balance'].includes(newType)) {
                    intervalContainer.style.display = 'inline-flex';
                } else {
                    intervalContainer.style.display = 'none';
                }
            }
        }
    });

    groupsContainer.addEventListener('input', (e) => {
        if (e.target.classList.contains('group-name-input')) {
            const idx = e.target.getAttribute('data-index');
            state.proxyGroups[idx].name = e.target.value;
        }
        if (e.target.classList.contains('group-interval-input')) {
            const idx = e.target.getAttribute('data-index');
            state.proxyGroups[idx].interval = parseInt(e.target.value) || 600;
        }
    });

    const renderGroups = () => {
        groupsContainer.innerHTML = '';

        // Build available proxies grouped by source
        const groupedProxies = {};
        groupedProxies['Special'] = ['DIRECT', 'REJECT', 'COMPATIBLE'];

        // Extract group names
        groupedProxies['Other Groups'] = state.proxyGroups.map(g => g.name);

        state.proxies.forEach(p => {
            if (!groupedProxies[p._source]) groupedProxies[p._source] = [];
            groupedProxies[p._source].push(p.name);
        });

        const sourceKeys = Object.keys(groupedProxies);

        state.proxyGroups.forEach((group, index) => {
            const div = document.createElement('div');
            div.className = 'group-item mb-4';
            div.id = `group-item-${index}`;

            const currentGroupProxies = group.proxies || [];

            let gridsHtml = '';
            let colorIndex = 0;

            sourceKeys.forEach(source => {
                const proxyNames = groupedProxies[source];
                if (!proxyNames || proxyNames.length === 0) return;

                let hasValidProxies = false;

                const listHtml = proxyNames.map((name, pIndex) => {
                    if (name === group.name) return ''; // don't self reference
                    hasValidProxies = true;
                    const isSelected = currentGroupProxies.includes(name);
                    const safeName = `cb-${index}-${source.replace(/\s+/g, '')}-${pIndex}`;
                    return `
                        <div class="proxy-list-item">
                            <input type="checkbox" id="${safeName}" class="group-proxy-cb" data-group-index="${index}" data-name="${name}" ${isSelected ? 'checked' : ''}>
                            <label for="${safeName}">${name}</label>
                        </div>
                    `;
                }).join('');

                if (hasValidProxies) {
                    gridsHtml += `
                        <div class="source-box color-${colorIndex % 5}">
                            <h4>${source}</h4>
                            <div class="proxy-selection-list">
                                ${listHtml}
                            </div>
                        </div>
                    `;
                    colorIndex++;
                }
            });

            div.innerHTML = `
                <div class="group-header">
                    <div class="group-title">
                        <input type="text" value="${group.name}" class="group-name-input" data-index="${index}" data-old-name="${group.name}" style="width: 180px; background: rgba(0,0,0,0.2); padding: 0.25rem 0.5rem; font-weight: 600; font-size: 1rem;">
                        <select class="group-type" data-index="${index}">
                            <option value="select" ${group.type === 'select' ? 'selected' : ''}>select</option>
                            <option value="url-test" ${group.type === 'url-test' ? 'selected' : ''}>url-test</option>
                            <option value="fallback" ${group.type === 'fallback' ? 'selected' : ''}>fallback</option>
                            <option value="load-balance" ${group.type === 'load-balance' ? 'selected' : ''}>load-balance</option>
                        </select>
                        <div class="interval-container" id="interval-container-${index}" style="display: ${['url-test', 'fallback', 'load-balance'].includes(group.type) ? 'inline-flex' : 'none'}; align-items: center; gap: 0.25rem; margin-left: 0.5rem;">
                            <span style="font-size: 0.8rem; color: var(--text-secondary);">interval:</span>
                            <input type="number" value="${group.interval || 600}" class="group-interval-input" data-index="${index}" style="width: 70px; background: rgba(0,0,0,0.2); padding: 0.25rem 0.5rem;">
                        </div>
                    </div>
                    <button class="danger icon-btn delete-group" data-index="${index}" title="Delete Group">
                        <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                    </button>
                </div>
                <div class="group-body">
                    <div class="mb-4" style="display:flex; justify-content:space-between; align-items:center;">
                        <span style="font-size: 0.875rem; color: var(--text-secondary)">Select proxies for this group:</span>
                        <button class="secondary select-all-btn" data-index="${index}" style="padding: 0.25rem 0.75rem; font-size: 0.75rem;">Select All</button>
                    </div>
                    <div class="group-source-grid">
                        ${gridsHtml}
                    </div>
                </div>
            `;
            groupsContainer.appendChild(div);
        });

        // Render rules to update policy select options if groups changed
        renderRules();
    };

    addGroupBtn.addEventListener('click', () => {
        state.proxyGroups.push({
            name: 'New Group',
            type: 'select',
            proxies: []
        });
        renderGroups();
    });

    // --- Rules Builder Logic ---
    const parseRule = (ruleStr) => {
        const parts = ruleStr.split(',');
        if (parts.length >= 3 && ['DOMAIN', 'DOMAIN-SUFFIX', 'DOMAIN-KEYWORD', 'IP-CIDR'].includes(parts[0])) {
            return { type: parts[0], arg: parts[1], policy: parts[2] };
        }
        return { type: 'RAW', arg: ruleStr, policy: '' };
    };

    const stringifyRule = (r) => {
        if (r.type === 'RAW') return r.arg;
        return `${r.type},${r.arg},${r.policy}`;
    };

    const renderRules = () => {
        rulesContainer.innerHTML = '';
        const groupNames = state.proxyGroups.map(g => g.name);
        const allPolicies = Array.from(new Set(['DIRECT', 'REJECT', 'PROXY', ...groupNames]));

        state.customRules.forEach((rule, idx) => {
            const div = document.createElement('div');
            div.className = 'rule-item';

            let policyOptionsHtml = allPolicies.map(p => `<option value="${p}" ${rule.policy === p ? 'selected' : ''}>${p}</option>`).join('');

            if (rule.type === 'RAW') {
                div.innerHTML = `
                    <select class="rule-type-select" data-index="${idx}">
                        <option value="DOMAIN">DOMAIN</option>
                        <option value="DOMAIN-SUFFIX">DOMAIN-SUFFIX</option>
                        <option value="DOMAIN-KEYWORD">DOMAIN-KEYWORD</option>
                        <option value="IP-CIDR">IP-CIDR</option>
                        <option value="RAW" selected>RAW</option>
                    </select>
                    <input type="text" class="rule-arg-input" data-index="${idx}" value="${rule.arg}" placeholder="Full rule string (e.g. RULE-SET,apple,DIRECT)" style="grid-column: span 2;">
                    <button class="danger icon-btn delete-rule" data-index="${idx}" title="Delete Rule">
                        <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                    </button>
                `;
            } else {
                div.innerHTML = `
                    <select class="rule-type-select" data-index="${idx}">
                        <option value="DOMAIN" ${rule.type === 'DOMAIN' ? 'selected' : ''}>DOMAIN</option>
                        <option value="DOMAIN-SUFFIX" ${rule.type === 'DOMAIN-SUFFIX' ? 'selected' : ''}>DOMAIN-SUFFIX</option>
                        <option value="DOMAIN-KEYWORD" ${rule.type === 'DOMAIN-KEYWORD' ? 'selected' : ''}>DOMAIN-KEYWORD</option>
                        <option value="IP-CIDR" ${rule.type === 'IP-CIDR' ? 'selected' : ''}>IP-CIDR</option>
                        <option value="RAW">RAW</option>
                    </select>
                    <input type="text" class="rule-arg-input" data-index="${idx}" value="${rule.arg}" placeholder="e.g. google.com">
                    <select class="rule-policy-select" data-index="${idx}">
                        ${policyOptionsHtml}
                    </select>
                    <button class="danger icon-btn delete-rule" data-index="${idx}" title="Delete Rule">
                        <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                    </button>
                `;
            }
            rulesContainer.appendChild(div);
        });
    };

    addRuleBtn.addEventListener('click', () => {
        state.customRules.unshift({
            type: 'DOMAIN-SUFFIX',
            arg: '',
            policy: state.proxyGroups.length > 0 ? state.proxyGroups[0].name : 'PROXY'
        });
        renderRules();
    });

    rulesContainer.addEventListener('change', (e) => {
        if (e.target.classList.contains('rule-type-select')) {
            const idx = e.target.getAttribute('data-index');
            state.customRules[idx].type = e.target.value;
            renderRules();
        }
        if (e.target.classList.contains('rule-policy-select')) {
            const idx = e.target.getAttribute('data-index');
            state.customRules[idx].policy = e.target.value;
        }
    });

    rulesContainer.addEventListener('input', (e) => {
        if (e.target.classList.contains('rule-arg-input')) {
            const idx = e.target.getAttribute('data-index');
            state.customRules[idx].arg = e.target.value;
        }
    });

    rulesContainer.addEventListener('click', (e) => {
        const delBtn = e.target.closest('.delete-rule');
        if (delBtn) {
            const idx = parseInt(delBtn.getAttribute('data-index'));
            state.customRules.splice(idx, 1);
            renderRules();
        }
    });

    const toggleRulesViewBtn = document.getElementById('toggle-rules-view-btn');
    const rulesTextareaContainer = document.getElementById('rules-textarea-container');
    const rulesTextareaBulk = document.getElementById('rules-textarea-bulk');
    const rulesHeader = document.querySelector('.rules-header');
    let isRulesTextView = false;

    toggleRulesViewBtn.addEventListener('click', () => {
        isRulesTextView = !isRulesTextView;
        if (isRulesTextView) {
            toggleRulesViewBtn.innerText = 'Switch to Builder';
            addRuleBtn.style.display = 'none';
            rulesContainer.style.display = 'none';
            rulesHeader.style.display = 'none';

            rulesTextareaBulk.value = state.customRules.map(stringifyRule).join('\n');
            rulesTextareaContainer.style.display = 'block';
        } else {
            toggleRulesViewBtn.innerText = 'Edit as Text';
            addRuleBtn.style.display = 'inline-block';
            rulesContainer.style.display = 'block';
            rulesHeader.style.display = 'grid';

            const lines = rulesTextareaBulk.value.split('\n').filter(r => r.trim() !== '');
            state.customRules = lines.map(parseRule);

            rulesTextareaContainer.style.display = 'none';
            renderRules();
        }
    });
    // ----------------------------

    // Generate Configuration
    generateBtn.addEventListener('click', async () => {
        syncRulesState();
        const rules = state.customRules.map(stringifyRule).filter(r => r.trim() !== '');

        generateBtn.classList.add('loading');
        generateBtn.disabled = true;

        // Filter out disabled proxies
        const activeProxies = state.proxies.filter(p => !state.disabledProxies.has(p.name));

        const activeProxyGroups = state.proxyGroups.map(g => {
            return {
                ...g,
                proxies: (g.proxies || []).filter(name => !state.disabledProxies.has(name))
            };
        });

        const payload = {
            proxies: activeProxies,
            proxy_groups: activeProxyGroups,
            rules: rules
        };

        try {
            const response = await fetch(window.BASE_URL + 'generate', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                throw new Error('Failed to generate configuration');
            }

            const data = await response.json();
            resultYaml.value = data.yaml;
            modal.classList.add('active');

            // Auto save state to server if a profile name exists
            const currentProfile = document.getElementById('profile-name').value.trim();
            if (currentProfile) {
                document.getElementById('save-profile-btn').click();
            }

        } catch (error) {
            showToast(`Error: ${error.message}`, true);
        } finally {
            generateBtn.classList.remove('loading');
            generateBtn.disabled = false;
        }
    });

    // YAML Persistence Logic in Modal

    closeModalBtn.addEventListener('click', () => {
        modal.classList.remove('active');
    });

    copyConfigBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(resultYaml.value).then(() => {
            const originalText = copyConfigBtn.innerHTML;
            copyConfigBtn.innerHTML = 'Copied!';
            setTimeout(() => {
                copyConfigBtn.innerHTML = originalText;
            }, 2000);
        });
    });

    downloadConfigBtn.addEventListener('click', () => {
        const blob = new Blob([resultYaml.value], { type: 'text/yaml' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'config.yaml';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    });

    document.getElementById('save-yaml-btn').addEventListener('click', async () => {
        const name = document.getElementById('profile-name').value.trim();
        if (!name) {
            showToast('Please enter a profile name first', true);
            return;
        }

        state.customYaml = resultYaml.value;
        
        // Trigger profile save
        document.getElementById('save-profile-btn').click();
    });

    document.getElementById('reset-config').addEventListener('click', () => {
        if (confirm('Are you sure you want to reset the YAML? This will discard your custom changes and regenerate from current settings.')) {
            state.customYaml = null;
            generateBtn.click(); // Regenerate
        }
    });

    // --- Proxy Group Sorting Logic ---
    const sortGroupsBtn = document.getElementById('sort-groups-btn');
    const sortModal = document.getElementById('sort-modal');
    const sortList = document.getElementById('sort-list');
    const applySortBtn = document.getElementById('apply-sort-btn');

    sortGroupsBtn.addEventListener('click', () => {
        renderSortList();
        sortModal.classList.add('active');
    });

    document.querySelectorAll('.close-modal-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            sortModal.classList.remove('active');
        });
    });

    const renderSortList = () => {
        sortList.innerHTML = '';
        state.proxyGroups.forEach((group, index) => {
            const div = document.createElement('div');
            div.className = 'sort-item';
            div.draggable = true;
            div.dataset.index = index;
            div.innerHTML = `
                <div class="drag-handle">
                    <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 8h16M4 16h16"></path></svg>
                </div>
                <div class="item-name">${group.name}</div>
                <div class="sort-actions">
                    <button class="sort-btn move-up" title="Move Up">
                        <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 15l7-7 7 7"></path></svg>
                    </button>
                    <button class="sort-btn move-down" title="Move Down">
                        <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
                    </button>
                </div>
            `;
            sortList.appendChild(div);

            div.querySelector('.move-up').addEventListener('click', (e) => {
                e.stopPropagation();
                if (index > 0) {
                    const temp = state.proxyGroups[index];
                    state.proxyGroups[index] = state.proxyGroups[index - 1];
                    state.proxyGroups[index - 1] = temp;
                    renderSortList();
                }
            });

            div.querySelector('.move-down').addEventListener('click', (e) => {
                e.stopPropagation();
                if (index < state.proxyGroups.length - 1) {
                    const temp = state.proxyGroups[index];
                    state.proxyGroups[index] = state.proxyGroups[index + 1];
                    state.proxyGroups[index + 1] = temp;
                    renderSortList();
                }
            });

            // Native Drag and Drop
            div.addEventListener('dragstart', () => {
                div.classList.add('ghost');
            });

            div.addEventListener('dragend', () => {
                div.classList.remove('ghost');
                const items = [...sortList.querySelectorAll('.sort-item')];
                const newOrder = items.map(item => parseInt(item.dataset.index));
                const newGroups = newOrder.map(idx => state.proxyGroups[idx]);
                state.proxyGroups = newGroups;
                renderSortList();
            });
        });

        sortList.addEventListener('dragover', (e) => {
            e.preventDefault();
            const draggingItem = sortList.querySelector('.ghost');
            const siblings = [...sortList.querySelectorAll('.sort-item:not(.ghost)')];
            const nextSibling = siblings.find(sibling => {
                return e.clientY <= sibling.offsetTop + sibling.offsetHeight / 2;
            });
            sortList.insertBefore(draggingItem, nextSibling);
        });
    };

    applySortBtn.addEventListener('click', () => {
        renderGroups();
        sortModal.classList.remove('active');
        showToast('Proxy groups reordered!');
    });

    // Click outside to close modal
    window.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.remove('active');
        if (e.target === sortModal) sortModal.classList.remove('active');
    });
});
