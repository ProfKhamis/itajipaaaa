const BASE_URL = 'https://api.derivws.com';
let accountList = [];
let optionsWebSocket = null;
let totalSessionProfit = 0;
const sessionProfitDisplay = document.getElementById("session-profit-display"); 
let activeTabId = 'tab-even-odd';
const edgeActiveContractIds = new Set();
const tnActiveContractIds = new Set();
let tnBatchOpenCount = 0;
const over2ActiveContractIds = new Set();
let over2BatchOpenCount = 0;
const patternOuActiveContractIds = new Set();
const patternO1U8ActiveContractIds = new Set();
let isAutoTradingPO18 = false;
let totalTradesExecutedPO18 = 0;
let patternO1U8Cooldown = false;
let recentDigitHistoryHG = []; // last 3 digits, own history for the Hedging Tool
let recentDigitHistoryPO18 = []; // own history so this tab never interferes with the other pattern tab

// Rise/Fall Signal tab state
const rfActiveContractIds = new Set();
let isAutoTradingRF = false;
let totalTradesExecutedRF = 0;
let rfCooldown = false;
let rfPriceHistory = []; // {price} objects, most recent last, reset whenever the symbol changes
const hlProActiveContractIds = new Set();
let isAutoTradingHLPro = false;
const RF_MAX_POINTS = 120;
const RF_FAST_PERIOD = 5;
const RF_SLOW_PERIOD = 20;
const RF_RSI_PERIOD = 14;
let isAutoTradingEO = false;
let isAutoTradingOU = false;
let autoBulkCooldown = false; 
let totalTradesExecutedOU = 0; 
let ouPatternMatchLabel = null;

// --- Loading / async feedback helpers ---
function setButtonLoading(button, isLoading, loadingText) {
    if (!button) return;
    if (isLoading) {
        if (button.dataset.originalHtml === undefined) {
            button.dataset.originalHtml = button.innerHTML;
        }
        button.classList.add('is-loading');
        button.disabled = true;
        button.innerHTML = `<span class="btn-spinner"></span>${loadingText || 'Working...'}`;
    } else {
        button.classList.remove('is-loading');
        button.disabled = false;
        if (button.dataset.originalHtml !== undefined) {
            button.innerHTML = button.dataset.originalHtml;
            delete button.dataset.originalHtml;
        }
    }
}

// DOM Bindings - Core & UI elements
const btnFetch = document.getElementById('btn-fetch-accounts');
const btnResetBalance = document.getElementById('btn-reset-balance');
const btnToggleStream = document.getElementById('btn-toggle-stream');
const tokenInput = document.getElementById('api-token');
const appIdInput = document.getElementById('app-id');
const apiStatus = document.getElementById('api-status');
const dropdown = document.getElementById('account-dropdown');
const balanceText = document.getElementById('active-balance');
const currencyText = document.getElementById('active-currency');
const badge = document.getElementById('account-type-badge');
const logConsole = document.getElementById('log-console');

// DOM Bindings - Market Data
const marketPanel = document.getElementById('market-data-panel');
const marketDropdown = document.getElementById('market-dropdown');
const liveTickValue = document.getElementById('live-tick-value');
const liveDigitValue = document.getElementById('live-digit-value');


// DOM Bindings - Strategy 1 (EO)
const btnBuyEO = document.getElementById('btn-buy-eo');
const btnToggleAutoEO = document.getElementById('btn-toggle-auto-eo');
const tradeStakeEO = document.getElementById('trade-stake-eo');
const tradeDurationEO = document.getElementById('trade-duration-eo');
const strategyModeEO = document.getElementById('strategy-mode-eo');

// DOM Bindings - Strategy 2 (OU)
const btnBuyOU = document.getElementById('btn-buy-ou');
const btnToggleAutoOU = document.getElementById('btn-toggle-auto-ou');
const tradeStakeOU = document.getElementById('trade-stake-ou');
const tradeDurationOU = document.getElementById('trade-duration-ou');
const predOverInput = document.getElementById('pred-over');
const predUnderInput = document.getElementById('pred-under');
const maxTradesOUInput = document.getElementById('max-trades-ou');
const patternTriggerOUCheckbox = document.getElementById('pattern-trigger-ou');
const singleTriggerOUCheckbox = document.getElementById('single-trigger-ou'); // fire on a single 4 or 5
let OU_SINGLE_TRIGGER_DIGITS = []; // filled when Auto Bulk Mode starts: your OVER digit and your UNDER digit
// The two "wait" modes are alternatives: turning one on turns the other off.
if (singleTriggerOUCheckbox && patternTriggerOUCheckbox) {
    singleTriggerOUCheckbox.addEventListener('change', () => { if (singleTriggerOUCheckbox.checked) patternTriggerOUCheckbox.checked = false; });
    patternTriggerOUCheckbox.addEventListener('change', () => { if (patternTriggerOUCheckbox.checked) singleTriggerOUCheckbox.checked = false; });
}
const ouPatternStatus = document.getElementById('ou-pattern-status');
const ouPatternDigitHistoryDisplay = document.getElementById('ou-pattern-digit-history');
const ouPatternLastMatchDisplay = document.getElementById('ou-pattern-last-match');
const loopUntilTargetOUCheckbox = document.getElementById('loop-until-target-ou');
const ouLoopStatus = document.getElementById('ou-loop-status');
const ouLoopCycleCountDisplay = document.getElementById('ou-loop-cycle-count');
const ouLoopStatusText = document.getElementById('ou-loop-status-text');
let ouLoopCycleCount = 0;
const ledgerBody = document.getElementById('ledger-body');
const emptyRow = document.getElementById('ledger-empty-row');

// DOM Bindings - Strategy 6 (Bulk Only Ups/Only Downs)
const btnBuyOUD = document.getElementById('btn-buy-oud');
const btnToggleAutoOUD = document.getElementById('btn-toggle-auto-oud');
const tradeStakeOUD = document.getElementById('trade-stake-oud');
const tradeDurationOUD = document.getElementById('trade-duration-oud');
const maxTradesOUDInput = document.getElementById('max-trades-oud');
const loopUntilTargetOUDCheckbox = document.getElementById('loop-until-target-oud');
const oudLoopStatus = document.getElementById('oud-loop-status');
const oudLoopCycleCountDisplay = document.getElementById('oud-loop-cycle-count');
const oudLoopStatusText = document.getElementById('oud-loop-status-text');
let oudLoopCycleCount = 0;
let isAutoTradingOUD = false;
let autoBulkCooldownOUD = false;
let totalTradesExecutedOUD = 0;

// DOM Bindings - Strategy 5 (Pattern-Triggered Over/Under)
const btnToggleAutoPOU = document.getElementById('btn-toggle-auto-pou');
const tradeStakePOU = document.getElementById('trade-stake-pou');
const tradeDurationPOU = document.getElementById('trade-duration-pou');
const maxTradesPOUInput = document.getElementById('max-trades-pou');
const patternDigitHistoryDisplay = document.getElementById('pattern-digit-history');
const patternLastMatchDisplay = document.getElementById('pattern-last-match');

// DOM Bindings - Take Profit / Stop Loss
const btnToggleTPSL = document.getElementById('btn-toggle-tpsl');
const tpTargetInput = document.getElementById('tp-target');
const slTargetInput = document.getElementById('sl-target');
const tpslProgressFill = document.getElementById('tpsl-progress-fill');
const tpslModalOverlay = document.getElementById('tpsl-modal-overlay');
const tpslModalIcon = document.getElementById('tpsl-modal-icon');
const tpslModalTitle = document.getElementById('tpsl-modal-title');
const tpslModalMessage = document.getElementById('tpsl-modal-message');
const tpslModalAmount = document.getElementById('tpsl-modal-amount');
const btnCloseTPSLModal = document.getElementById('btn-close-tpsl-modal');
let isTPSLArmed = false;

// DOM Bindings - Bulk Over 2 (digit-trigger batch buyer)
const btnBuyBulkOver2 = document.getElementById('btn-buy-bulk-over2');
const tradeStakeOver2 = document.getElementById('trade-stake-over2');
const tradeDurationOver2 = document.getElementById('trade-duration-over2');
const triggerModeOver2Select = document.getElementById('trigger-mode-over2');
const triggerDigitOver2Input = document.getElementById('trigger-digit-over2');
const triggerDigitLabelOver2 = document.getElementById('trigger-digit-label-over2');
const triggerDigit2Over2Input = document.getElementById('trigger-digit-2-over2');
const triggerDigit2WrapperOver2 = document.getElementById('trigger-digit-2-wrapper-over2');
const contractsPerTriggerOver2Input = document.getElementById('contracts-per-trigger-over2');
const maxTriggersOver2Input = document.getElementById('max-triggers-over2');
const overBarrierOver2Input = document.getElementById('over-barrier-over2');
const over2RunProgressDisplay = document.getElementById('over2-run-progress');
let isBulkOver2Armed = false;
let bulkOver2TriggersFired = 0;
let bulkOver2Cooldown = false;
let isAutoTradingPOU = false;
let totalTradesExecutedPOU = 0;
let patternCooldown = false;
let recentDigitHistory = []; 
let recentDigitHistoryPOU = []; // Pattern Over/Under only: sized to the longest trigger (the shared history above stays at 2)
let digitFrequencyWindow = []; // rolling window for Differs auto-predict (hot digit)

// --- Last-digit accuracy -------------------------------------------------------------
// A quote such as 1234.40 arrives as the number 1234.4, so toString() loses the trailing
// zero and the digit reads as 4 instead of 0. To read the true last digit we need each
// market's decimal places. They come from (in this order of trust): the tick's pip_size,
// the tick's pip, the active_symbols list, and finally the most decimals ever seen on
// that market (which converges within a couple of ticks). We always use the largest.
const symbolPipDecimals = {};   // symbol -> decimals reported by active_symbols
const learnedDecimals = {};     // symbol -> most decimals seen in a quote so far
const loggedDecimals = {};      // symbol -> last decimals we announced in the console
let digitWarmupTicks = 0;       // ticks skipped after subscribing when no pip info exists

function getSymbolDecimals(symbol) {
    const key = symbol || marketDropdown.value;
    return Math.max(symbolPipDecimals[key] || 0, learnedDecimals[key] || 0);
}

// Format a spot for the ledger at the market's real precision (never rounded to 2 decimals).
// Prefers the exact display string Deriv sends with the contract when it is present.
function formatSpot(displayValue, rawValue, symbol) {
    if (displayValue !== undefined && displayValue !== null && displayValue !== "") return String(displayValue);
    const n = Number(rawValue);
    if (!isFinite(n)) return String(rawValue);
    const dec = getSymbolDecimals(symbol);
    return dec > 0 ? n.toFixed(dec) : String(rawValue);
}

function decimalsFromPipValue(v) {
    if (v === undefined || v === null) return null;
    const n = Number(v);
    if (!isFinite(n) || n <= 0) return null;
    if (n < 1) {                                   // pip such as 0.01 -> 2 decimals
        const d = Math.round(-Math.log10(n));
        return d <= 10 ? d : null;
    }
    if (Number.isInteger(n) && n <= 10) return n;  // pip_size such as 2 -> 2 decimals
    return null;
}
const HOT_DIGIT_WINDOW_SIZE = 20;

function getHotDigit() {
    if (digitFrequencyWindow.length === 0) return null;
    const counts = new Array(10).fill(0);
    digitFrequencyWindow.forEach(d => counts[d]++);
    let hotDigit = 0;
    for (let d = 1; d <= 9; d++) {
        if (counts[d] > counts[hotDigit]) hotDigit = d;
    }
    return hotDigit;
}

const DIGIT_PATTERNS = [
    { digits: [2, 0], contract_type: 'DIGITOVER', barrier: '2', label: 'Over 2 (2\u2194 0 pattern)' },
    { digits: [7, 9], contract_type: 'DIGITUNDER', barrier: '7', label: 'Under 7 (7\u2194 9 pattern)' }
];

// Trigger = ANY number of digits (1 to 8). The most recent ticks must equal the trigger digits back-to-back,
// in the order typed or reversed (for 2 digits that is the familiar "either order"; 1 digit = that digit printed).
function matchDigitPattern(history) {
    return DIGIT_PATTERNS.find(p => {
        const n = p.digits.length;
        if (n < 1 || history.length < n) return false;
        const tail = history.slice(-n);
        return tail.every((d, i) => d === p.digits[i]) || tail.every((d, i) => d === p.digits[n - 1 - i]);
    }) || null;
}

function matchConsecutivePair(history, digitA, digitB) {
    if (history.length < 2) return false;
    const [a, b] = history;
    return (a === digitA && b === digitB) || (a === digitB && b === digitA);
}

// Bulk OU pattern trigger: fires when the last two digits are each a member of
// {digitA, digitB} - covers both orders AND either digit repeating (e.g. 4,5 / 5,4 / 4,4 / 5,5).
function matchOUTriggerPair(history, digitA, digitB) {
    if (history.length < 2) return false;
    const [a, b] = history;
    const isMember = (d) => d === digitA || d === digitB;
    return isMember(a) && isMember(b);
}

if (triggerModeOver2Select) {
    triggerModeOver2Select.addEventListener('change', () => {
        const isDouble = triggerModeOver2Select.value === 'double';
        if (triggerDigit2WrapperOver2) triggerDigit2WrapperOver2.style.display = isDouble ? 'flex' : 'none';
        if (triggerDigitLabelOver2) triggerDigitLabelOver2.textContent = isDouble ? "First Trigger Digit (0-9):" : "Trigger Digit (0-9):";
    });
}

// --- TAKE PROFIT / STOP LOSS ---
function updateSessionProfitUI() {
    if (sessionProfitDisplay) {
        sessionProfitDisplay.textContent = totalSessionProfit.toFixed(2);
        sessionProfitDisplay.style.color = totalSessionProfit > 0
            ? "var(--accent-green)"
            : totalSessionProfit < 0
                ? "var(--accent-red)"
                : "var(--text-primary)";
    }
    updateTPSLProgressBar();
}

function updateTPSLProgressBar() {
    if (!tpslProgressFill) return;
    const tpTarget = parseFloat(tpTargetInput.value) || 0;
    const slTarget = parseFloat(slTargetInput.value) || 0;

    if (tpTarget <= 0 && slTarget <= 0) {
        tpslProgressFill.style.width = '0%';
        tpslProgressFill.style.left = '50%';
        return;
    }

    let halfWidthPct;
    if (totalSessionProfit >= 0) {
        halfWidthPct = tpTarget > 0 ? Math.min(totalSessionProfit / tpTarget, 1) * 50 : 0;
        tpslProgressFill.style.left = '50%';
        tpslProgressFill.style.width = `${halfWidthPct}%`;
        tpslProgressFill.style.backgroundColor = 'var(--accent-green)';
    } else {
        halfWidthPct = slTarget > 0 ? Math.min(Math.abs(totalSessionProfit) / slTarget, 1) * 50 : 0;
        tpslProgressFill.style.left = `${50 - halfWidthPct}%`;
        tpslProgressFill.style.width = `${halfWidthPct}%`;
        tpslProgressFill.style.backgroundColor = 'var(--accent-red)';
    }
}

function checkTPSLHit() {
    if (!isTPSLArmed) return;
    const tpTarget = parseFloat(tpTargetInput.value) || 0;
    const slTarget = parseFloat(slTargetInput.value) || 0;

    if (tpTarget > 0 && totalSessionProfit >= tpTarget) {
        haltAllAutoModes();
        disarmTPSL();
        showTPSLModal(true, totalSessionProfit);
    } else if (slTarget > 0 && totalSessionProfit <= -slTarget) {
        haltAllAutoModes();
        disarmTPSL();
        showTPSLModal(false, totalSessionProfit);
    }
}

function showTPSLModal(isWin, amount) {
    if (!tpslModalOverlay) return;
    if (isWin) {
        tpslModalIcon.textContent = "";
        tpslModalTitle.textContent = "Take Profit Hit!";
        tpslModalMessage.textContent = "Nice work — you hit your session take profit target. Consider calling it here.";
        tpslModalAmount.textContent = `+${amount.toFixed(2)} USD`;
        tpslModalAmount.className = "modal-amount win";
    } else {
        tpslModalIcon.textContent = "";
        tpslModalTitle.textContent = "Stop Loss Hit";
        tpslModalMessage.textContent = "Your session stop loss was reached, so auto-trading has been halted to protect your balance.";
        tpslModalAmount.textContent = `${amount.toFixed(2)} USD`;
        tpslModalAmount.className = "modal-amount loss";
    }
    tpslModalOverlay.style.display = 'flex';
}

if (btnCloseTPSLModal) {
    btnCloseTPSLModal.addEventListener('click', () => {
        tpslModalOverlay.style.display = 'none';
    });
}

function armTPSL() {
    isTPSLArmed = true;
    btnToggleTPSL.textContent = "Disarm TP/SL";
    btnToggleTPSL.classList.add('stream-active');
    tpTargetInput.disabled = true;
    slTargetInput.disabled = true;
    totalSessionProfit = 0;
    updateSessionProfitUI();
    logToConsole(`[TP/SL] Armed. Take Profit: $${tpTargetInput.value} | Stop Loss: $${slTargetInput.value}`, "success-msg");
}

function disarmTPSL() {
    isTPSLArmed = false;
    btnToggleTPSL.textContent = "Arm TP/SL";
    btnToggleTPSL.classList.remove('stream-active');
    tpTargetInput.disabled = false;
    slTargetInput.disabled = false;
}
if (btnToggleTPSL) {
    btnToggleTPSL.addEventListener('click', () => {
        if (isTPSLArmed) {
            disarmTPSL();
            logToConsole("[TP/SL] Disarmed by user.");
        } else {
            armTPSL();
        }
    });
}

function haltAllAutoModes() {
    if (isAutoTradingEO) toggleAutoEO(false);
    if (isAutoTradingOU) toggleAutoOU(false);
    if (isAutoTradingOUD) toggleAutoOUD(false);
    if (isAutoTradingPOU) toggleAutoPOU(false);
    if (isAutoTradingPO18) toggleAutoPO18(false);
    if (isAutoTradingRF) toggleAutoRF(false);
    if (isAutoTradingHLPro) hlProToggleAuto(false, "Risk Guard stopped auto-trading.");
    if (isAutoTradingBRF) toggleAutoBRF(false);
    if (isBulkOver2Armed) disarmBulkOver2();
    if (isAutoModeTN) toggleAutoTN(false);
    if (isEdgeRotationActive) stopEdgeRotation("Stopped - session TP/SL hit.");
    if (isAutoTradingHG) toggleAutoHG(false);
    if (isAutoTradingFlip) toggleAutoFlip(false);
    if (isAutoTradingBeast) toggleAutoBeast(false);
    if (isAutoTradingMagic) toggleAutoMagic(false);
    logToConsole("[Risk Management] All auto-trading modes halted.", "error-msg");
}

// --- BULK OVER 2 BUYING IN BATCHES KIJANA---
btnBuyBulkOver2.addEventListener('click', () => {
    if (isBulkOver2Armed) {
        disarmBulkOver2();
    } else {
        armBulkOver2();
    }
});

function armBulkOver2() {
    if (isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        return;
    }
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) {
        logToConsole("Error: Real-time stream must be connected before running trades.", "error-msg");
        return;
    }
    bulkOver2TriggersFired = 0;
    bulkOver2Cooldown = false;
    isBulkOver2Armed = true;

    btnBuyBulkOver2.textContent = "Disarm Bulk Over 2";
    btnBuyBulkOver2.classList.add('stream-active');
    tradeStakeOver2.disabled = true;
    tradeDurationOver2.disabled = true;
    if (triggerModeOver2Select) triggerModeOver2Select.disabled = true;
    triggerDigitOver2Input.disabled = true;
    if (triggerDigit2Over2Input) triggerDigit2Over2Input.disabled = true;
    contractsPerTriggerOver2Input.disabled = true;
    maxTriggersOver2Input.disabled = true;
    overBarrierOver2Input.disabled = true;
    if (over2RunProgressDisplay) over2RunProgressDisplay.textContent = `0 / ${maxTriggersOver2Input.value}`;

    const isDouble = triggerModeOver2Select && triggerModeOver2Select.value === 'double';
    const watchDesc = isDouble
        ? `digits ${triggerDigitOver2Input.value} & ${triggerDigit2Over2Input.value} landing back-to-back`
        : `digit ${triggerDigitOver2Input.value}`;
    logToConsole(`[Bulk Over] Armed. Watching for ${watchDesc} -- will buy ${contractsPerTriggerOver2Input.value} Over ${overBarrierOver2Input.value} contracts each time it fires.`, "success-msg");
}

function disarmBulkOver2() {
    isBulkOver2Armed = false;
    btnBuyBulkOver2.textContent = "Arm Bulk Over 2";
    btnBuyBulkOver2.classList.remove('stream-active');
    tradeStakeOver2.disabled = false;
    tradeDurationOver2.disabled = false;
    if (triggerModeOver2Select) triggerModeOver2Select.disabled = false;
    triggerDigitOver2Input.disabled = false;
    if (triggerDigit2Over2Input) triggerDigit2Over2Input.disabled = false;
    contractsPerTriggerOver2Input.disabled = false;
    maxTriggersOver2Input.disabled = false;
    overBarrierOver2Input.disabled = false;
    logToConsole("[Bulk Over] Disarmed.");
}

function fireBulkOver2Batch() {
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) {
        logToConsole("Error: Real-time stream must be connected before running trades.", "error-msg");
        disarmBulkOver2();
        return;
    }

    const symbol = marketDropdown.value;
    const stake = parseFloat(tradeStakeOver2.value);
    const duration = parseInt(tradeDurationOver2.value, 10);
    const currency = currencyText.textContent || "USD";
    const batchSize = parseInt(contractsPerTriggerOver2Input.value, 10) || 1;
    const overBarrier = overBarrierOver2Input.value.toString();
    const bulkRunToken = "BULK_OVER2_" + Date.now();
    challengeBatchExpectedCounts[bulkRunToken] = batchSize;

    const overPayload = JSON.stringify({
        "buy": 1,
        "price": stake,
        "subscribe": 1,
        "parameters": {
            "amount": stake,
            "basis": "stake",
            "contract_type": "DIGITOVER",
            "currency": currency,
            "duration": duration,
            "duration_unit": "t",
            "underlying_symbol": symbol,
            "barrier": overBarrier
        },
        "passthrough": { "bulkRunId": bulkRunToken }
    });

    for (let i = 0; i < batchSize; i++) {
        optionsWebSocket.send(overPayload);
    }

    bulkOver2TriggersFired += 1;
    const maxTriggers = parseInt(maxTriggersOver2Input.value, 10) || 10;
    if (over2RunProgressDisplay) over2RunProgressDisplay.textContent = `${bulkOver2TriggersFired} / ${maxTriggers}`;
    logToConsole(`[Bulk Over] Trigger digit hit \u2014 bought ${batchSize} Over ${overBarrier} contracts. (${bulkOver2TriggersFired}/${maxTriggers} triggers)`, "success-msg");

    if (bulkOver2TriggersFired >= maxTriggers) {
        logToConsole("[Bulk Over] Max trigger cap reached. Disarming.", "success-msg");
        disarmBulkOver2();
        return;
    }

    bulkOver2Cooldown = true;
    over2BatchOpenCount = batchSize;
}

// --- TAB NAVIGATION LOGIC ---
const dashboardContainer = document.querySelector('.dashboard-container');
const focusBar = document.getElementById('focus-bar');
const btnExitFocus = document.getElementById('btn-exit-focus');

function enterFocusMode() {
    if (dashboardContainer) dashboardContainer.classList.add('focus-mode');
    if (focusBar) focusBar.style.display = 'flex';
}

function exitFocusMode() {
    if (dashboardContainer) dashboardContainer.classList.remove('focus-mode');
    if (focusBar) focusBar.style.display = 'none';
}

document.querySelectorAll('.tab-btn').forEach(button => {
    button.addEventListener('click', () => {
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));

        button.classList.add('active');
        activeTabId = button.getAttribute('data-target');
        document.getElementById(activeTabId).classList.add('active');
        enterFocusMode();

        logToConsole(`Switched View: ${button.textContent}`, "system-msg");
    });
});

if (btnExitFocus) {
    btnExitFocus.addEventListener('click', exitFocusMode);
}

document.querySelectorAll('.quick-nav-link').forEach(link => {
    const target = link.getAttribute('href');
    if (target === '#section-setup' || target === '#section-market' || target === '#section-logs') {
        link.addEventListener('click', exitFocusMode);
    }
});

window.addEventListener('DOMContentLoaded', () => {
    const savedToken = localStorage.getItem('deriv_pat_token');
    const savedAppId = localStorage.getItem('deriv_app_id');
    if (savedToken) tokenInput.value = savedToken;
    if (savedAppId) appIdInput.value = savedAppId;
});

// --- API SYNC EXECUTION CONNECTIONS ---
btnFetch.addEventListener('click', async () => {
    const token = tokenInput.value.trim();
    const appId = appIdInput.value.trim();
    if (!token || !appId) return;

    setButtonLoading(btnFetch, true, 'Connecting...');
    apiStatus.textContent = "Connecting...";

    try {
        const response = await fetch(`${BASE_URL}/trading/v1/options/accounts`, {
            method: 'GET',
            headers: { 'Deriv-App-ID': appId, 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
        });
        const result = JSON.parse(await response.text());
        accountList = result.data || [];
        localStorage.setItem('deriv_pat_token', token);
        localStorage.setItem('deriv_app_id', appId);
        apiStatus.textContent = "Synced";
        populateDropdown(accountList);
    } catch (e) {
        apiStatus.textContent = "Failed";
        logToConsole(e.message, "error-msg");
    } finally {
        setButtonLoading(btnFetch, false);
    }
});

document.getElementById("btn-clear-ledger").addEventListener("click", () => {
    const ledgerBody = document.getElementById("ledger-body");

    if (!ledgerBody) {
        console.error("CRITICAL: ledger-body not found in the DOM!");
        return;
    }

    ledgerBody.innerHTML = '';
    const emptyRow = document.createElement('tr');
    emptyRow.id = 'ledger-empty-row';
    emptyRow.innerHTML = `
        <td colspan="3" style="text-align: center; color: #888; padding: 20px;">
            No bulk operations logged in this session yet.
        </td>
    `;
    ledgerBody.appendChild(emptyRow);
    totalTradesExecutedTN = 0;
    if (typeof totalSessionProfit !== 'undefined') {
        totalSessionProfit = 0;
        updateSessionProfitUI();
    }

    logToConsole("Ledger cleared successfully.");
});

function addToLedger(data) {
    const ledgerBody = document.getElementById("ledger-body");
    const emptyRow = document.getElementById("ledger-empty-row");
    if (emptyRow) {
        ledgerBody.innerHTML = ""; 
    }

    // 2. Creating a new row
    const row = document.createElement("tr");
    row.innerHTML = `
        <td>${data.type}</td>
        <td>${data.spot}</td>
        <td style="text-align: right;">${data.price}</td>
    `;

    ledgerBody.appendChild(row);
}

function populateDropdown(accounts) {
    dropdown.innerHTML = "";
    accounts.forEach(acc => {
        const opt = document.createElement('option');
        opt.value = acc.account_id;
        opt.textContent = `${acc.account_id} (${acc.account_type})`;
        dropdown.appendChild(opt);
    });
    dropdown.disabled = false;
    updateActiveAccountView(accounts[0].account_id);
}

dropdown.addEventListener('change', (e) => {
    disconnectExistingStream();
    updateActiveAccountView(e.target.value);
});

function updateActiveAccountView(accountId) {
    const selected = accountList.find(a => a.account_id === accountId);
    if (!selected) return;
    balanceText.textContent = selected.balance.toLocaleString(undefined, { minimumFractionDigits: 2 });
    currencyText.textContent = selected.currency;
    badge.textContent = selected.account_type;
    badge.className = `badge ${selected.account_type}`;
if (selected.account_type === 'demo') {
        btnResetBalance.style.display = 'block';
        btnResetBalance.disabled = false;
    } else {
        btnResetBalance.style.display = 'none';
    }
    logToConsole(`Switched active context to: ${accountId}`);
}

/*
 Reset Demo Account Balance (POST /trading/v1/options/accounts/{account_id}/reset-demo-balance)
 */
btnResetBalance.addEventListener('click', async () => {
    const token = tokenInput.value.trim();
    const appId = appIdInput.value.trim();
    const activeAccountId = dropdown.value;

    if (!activeAccountId) return;
    btnResetBalance.disabled = true;

    try {
        const response = await fetch(`${BASE_URL}/trading/v1/options/accounts/${activeAccountId}/reset-demo-balance`, {
            method: 'POST',
            headers: {
                'Deriv-App-ID': appId,
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        const responseText = await response.text();
        if (!response.ok) {
            const errorJson = JSON.parse(responseText);
            throw new Error(errorJson.errors ? errorJson.errors[0].message : "Reset failed");
        }

        const result = JSON.parse(responseText);
        logToConsole(`Demo balance successfully reset to ${result.data.balance} ${result.data.currency}.`, "success-msg");
        
        const targetAcc = accountList.find(a => a.account_id === activeAccountId);
        if (targetAcc) {
            targetAcc.balance = result.data.balance;
            updateActiveAccountView(activeAccountId);
        }
    } catch (error) {
        logToConsole(`Reset Failed: ${error.message}`, "error-msg");
    } finally {
        btnResetBalance.disabled = false;
    }
})

// --- WEBSOCKET ROUTING SWITCHBOARD ---
// Connection health: the browser can take minutes to notice a half-dead socket (the stream just
// goes quiet), and the old onclose silently stopped every auto-mode. We now (1) ping + watch for
// silence, (2) auto-reconnect with a fresh OTP, (3) re-subscribe to open contracts so their
// settlements still arrive.
const WS_HEARTBEAT_MS = 5000;
const WS_STALE_AFTER_MS = 20000;
const WS_OTP_TIMEOUT_MS = 20000;
const WS_CONNECT_TIMEOUT_MS = 20000;
const WS_RECONNECT_MAX_DELAY_MS = 30000;
const WS_STABLE_CONNECTION_MS = 30000;
let wsManualDisconnect = false;
let wsIsReconnecting = false;
let wsReconnectAttempts = 0;
let wsReconnectTimer = null;
let wsHeartbeatTimer = null;
let wsConnectWatchdog = null;
let wsConnectedAt = 0;
let wsConnectAttempt = 0;
let wsOtpPending = false;
let lastSocketMsgAt = 0;
const openContractIds = new Set();

function trackOpenContracts(incoming) {
    rgTrack(incoming);
    if (incoming.msg_type === "buy" && incoming.buy && incoming.buy.contract_id) {
        openContractIds.add(incoming.buy.contract_id);
    } else if (incoming.msg_type === "proposal_open_contract" && incoming.proposal_open_contract) {
        const c = incoming.proposal_open_contract;
        if (!c.contract_id) return;
        if (c.status === "won" || c.status === "lost" || c.is_sold) openContractIds.delete(c.contract_id);
        else openContractIds.add(c.contract_id);
    }
}

function stopHeartbeat() {
    if (wsHeartbeatTimer) { clearInterval(wsHeartbeatTimer); wsHeartbeatTimer = null; }
}

function checkSocketHealth() {
    const ws = optionsWebSocket;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (Date.now() - lastSocketMsgAt > WS_STALE_AFTER_MS) {
        handleSocketDrop(`no data received for ${Math.round((Date.now() - lastSocketMsgAt) / 1000)}s`);
        return;
    }
    try { ws.send(JSON.stringify({ "ping": 1 })); } catch (err) { /* handled by the stale check */ }
}

function startHeartbeat() {
    stopHeartbeat();
    lastSocketMsgAt = Date.now();
    wsHeartbeatTimer = setInterval(checkSocketHealth, WS_HEARTBEAT_MS);
}

function cancelReconnect() {
    if (wsReconnectTimer) { clearTimeout(wsReconnectTimer); wsReconnectTimer = null; }
    wsIsReconnecting = false;
}

// Called when the socket closed by itself or went silent. Keeps auto-modes alive and reconnects.
function handleSocketDrop(reason) {
    stopHeartbeat();
    if (wsConnectWatchdog) { clearTimeout(wsConnectWatchdog); wsConnectWatchdog = null; }
    if (wsConnectedAt && Date.now() - wsConnectedAt >= WS_STABLE_CONNECTION_MS) wsReconnectAttempts = 0;
    wsConnectedAt = 0;
    const dead = optionsWebSocket;
    if (dead) {
        dead.onopen = dead.onmessage = dead.onclose = dead.onerror = null; // a stale socket must never touch the new one
        try { dead.close(); } catch (err) { /* already gone */ }
    }
    if (wsManualDisconnect) { disconnectExistingStream(); return; }
    logToConsole(`[Stream] Connection lost (${reason}). Reconnecting - open trades will be re-synced.`, "error-msg");
    scheduleReconnect();
}

function scheduleReconnect() {
    if (wsReconnectTimer || wsManualDisconnect) return;
    wsIsReconnecting = true;
    const delay = Math.min(1000 * Math.pow(2, Math.min(wsReconnectAttempts, 5)), WS_RECONNECT_MAX_DELAY_MS);
    wsReconnectAttempts += 1;
    setButtonLoading(btnToggleStream, false);
    btnToggleStream.disabled = false;
    btnToggleStream.textContent = "Reconnecting... (click to cancel)";
    btnToggleStream.classList.remove('stream-active');
    logToConsole(`[Stream] Reconnect attempt ${wsReconnectAttempts} in ${Math.round(delay / 1000)}s...`);
    wsReconnectTimer = setTimeout(async () => {
        wsReconnectTimer = null;
        if (wsManualDisconnect) return;
        if (optionsWebSocket && (optionsWebSocket.readyState === WebSocket.OPEN || optionsWebSocket.readyState === WebSocket.CONNECTING)) return;
        try {
            await connectStream();
        } catch (err) {
            logToConsole(`[Stream] Reconnect attempt failed: ${err.message}`, "error-msg");
            scheduleReconnect();
        }
    }, delay);
}

// Coming back to a backgrounded tab: check the socket straight away instead of waiting for the next beat.
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkSocketHealth(); });
window.addEventListener('online', () => {
    if (!wsIsReconnecting || wsManualDisconnect || wsOtpPending) return;
    if (optionsWebSocket && (optionsWebSocket.readyState === WebSocket.OPEN || optionsWebSocket.readyState === WebSocket.CONNECTING)) return;
    if (wsReconnectTimer) { clearTimeout(wsReconnectTimer); wsReconnectTimer = null; }
    wsReconnectAttempts = 0;
    scheduleReconnect();
});

btnToggleStream.addEventListener('click', async () => {
    if (wsIsReconnecting) {
        wsManualDisconnect = true;
        cancelReconnect();
        disconnectExistingStream();
        return;
    }
    if (optionsWebSocket || btnToggleStream.classList.contains('stream-active')) {
        wsManualDisconnect = true;
        disconnectExistingStream();
        return;
    }
    const activeAccountId = dropdown.value;
    if (!activeAccountId) return;

    wsManualDisconnect = false;
    wsReconnectAttempts = 0;
    btnToggleStream.disabled = true;
    setButtonLoading(btnToggleStream, true, 'Connecting...');

    try {
        await connectStream();
    } catch (error) {
        logToConsole(`[Stream] Connection failed: ${error.message}`, "error-msg");
        setButtonLoading(btnToggleStream, false);
        btnToggleStream.disabled = false;
        scheduleReconnect();
    }
});

// Opens one socket (fresh OTP every time - the URL is single use). Used by both Connect and auto-reconnect.
async function connectStream() {
    const token = tokenInput.value.trim();
    const appId = appIdInput.value.trim();
    const activeAccountId = dropdown.value;
    const attempt = ++wsConnectAttempt;

    wsOtpPending = true;
    let wsUrl;
    const otpController = new AbortController();
    const otpTimeout = setTimeout(() => otpController.abort(), WS_OTP_TIMEOUT_MS);
    try {
        const response = await fetch(`${BASE_URL}/trading/v1/options/accounts/${activeAccountId}/otp`, {
            method: 'POST',
            headers: { 'Deriv-App-ID': appId, 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            signal: otpController.signal
        });
        const responseText = await response.text();
        let result;
        try {
            result = JSON.parse(responseText);
        } catch (error) {
            throw new Error(`OTP request returned invalid JSON (HTTP ${response.status}).`);
        }
        const apiMessage = result && result.errors && result.errors[0] && result.errors[0].message;
        if (!response.ok || !result || !result.data || !result.data.url) {
            throw new Error(apiMessage || `OTP request failed (HTTP ${response.status}).`);
        }
        wsUrl = result.data.url;
    } catch (error) {
        if (otpController.signal.aborted) throw new Error('OTP request timed out.');
        throw error;
    } finally {
        clearTimeout(otpTimeout);
        if (attempt === wsConnectAttempt) wsOtpPending = false;
    }
    if (attempt !== wsConnectAttempt || wsManualDisconnect || activeAccountId !== dropdown.value) return;

    const ws = new WebSocket(wsUrl);
    rgWrapSocket(ws);          // Risk Guard sits in front of every buy
    optionsWebSocket = ws;
    wsConnectWatchdog = setTimeout(() => {
        if (ws === optionsWebSocket && ws.readyState === WebSocket.CONNECTING) handleSocketDrop('connection timed out');
    }, WS_CONNECT_TIMEOUT_MS);

    ws.onopen = () => {
        if (ws !== optionsWebSocket || wsManualDisconnect) { try { ws.close(); } catch (err) {} return; }
        if (wsConnectWatchdog) { clearTimeout(wsConnectWatchdog); wsConnectWatchdog = null; }
        const wasReconnect = wsIsReconnecting;
        wsIsReconnecting = false;
        wsConnectedAt = Date.now();
        logToConsole(wasReconnect ? "Reconnected! Live Stream Active again." : "Connected! Live Stream Active.", "success-msg");
        // Deriv's new API authenticates through the OTP in the URL - no "authorize" message must be sent after connecting.
        setButtonLoading(btnToggleStream, false);
        btnToggleStream.disabled = false;
        btnToggleStream.textContent = "Disconnect Stream";
        btnToggleStream.classList.add('stream-active');
        marketPanel.style.display = 'flex';

        startHeartbeat();
        updateTradeControlsState(true);
        requestActiveSymbols(ws);

        // Trades that were running when the socket dropped: re-subscribe so their result still comes through.
        if (wasReconnect && openContractIds.size) {
            logToConsole(`[Stream] Re-syncing ${openContractIds.size} open trade(s).`);
            openContractIds.forEach(id => ws.send(JSON.stringify({ "proposal_open_contract": 1, "contract_id": id, "subscribe": 1 })));
        }
    };

    ws.onmessage = (event) => {
    if (ws !== optionsWebSocket) return;
    lastSocketMsgAt = Date.now();
    const incoming = JSON.parse(event.data);
    trackOpenContracts(incoming);
    if (typeof hcOnMessage === 'function' && hcOnMessage(incoming)) return;
    if (incoming.msg_type === "active_symbols" && !incoming.error) {
        const list = Array.isArray(incoming.active_symbols) ? incoming.active_symbols.filter(x => x && (x.underlying_symbol || x.symbol)) : [];
        if (!list.length) { logToConsole("[Stream] Symbol list came back empty.", "error-msg"); return; }
        list.forEach(x => { if (!x.underlying_symbol) { x.underlying_symbol = x.symbol; x.underlying_symbol_name = x.underlying_symbol_name || x.display_name || x.symbol; } });
        try {
            populateMarketDropdown(list);
            if (symbolsRetryTimer) { clearTimeout(symbolsRetryTimer); symbolsRetryTimer = null; }
            logToConsole(`[Stream] Loaded ${list.length} symbols.`, "success-msg");
        } catch (err) {
            logToConsole(`[Stream] Could not load symbols: ${err.message}`, "error-msg");
            console.error(err);
        }
        return;
    }
    if (incoming.req_id && hgPending[incoming.req_id]) {
        const done = hgPending[incoming.req_id];
        delete hgPending[incoming.req_id];
        done(incoming);
        return;
    }
    if (incoming.error) {
        const reqType = incoming.echo_req ? (Object.keys(incoming.echo_req).find(k => ['buy', 'proposal_open_contract', 'sell', 'proposal'].includes(k))
            || Object.keys(incoming.echo_req).find(k => !['req_id', 'passthrough', 'subscribe', 'end', 'style', 'granularity', 'count', 'adjust_start_time'].includes(k))) : 'unknown';
        const reqSym = incoming.echo_req && (incoming.echo_req.ticks || incoming.echo_req.ticks_history);
        logToConsole(`[Stream Error] (${reqType}${reqSym ? ' ' + reqSym : ''}) ${incoming.error.code}: ${incoming.error.message}`, "error-msg");
        if (incoming.echo_req && incoming.echo_req.ticks && incoming.echo_req.ticks === marketDropdown.value) {
            scheduleTickRetry("server rejected the tick subscription");
        }

        if (incoming.echo_req?.passthrough?.bulkRunId?.startsWith("EDGE_")) {
            edgeOpenTradeCount = Math.max(0, edgeOpenTradeCount - 1);
            if (isEdgeRotationActive) {
                logToConsole(`[Over 0 / Under 9] A trade failed to open (${incoming.error.message}) - continuing with the rest.`, "error-msg");
            } else {
                stopEdgeRotation(`Stopped - buy failed: ${incoming.error.message}`);
            }
        }
        if (incoming.echo_req?.passthrough?.bulkRunId?.startsWith("PATTERN_O1U8_")) {
            patternBurstOnError(PATTERN_BURST_PO18, incoming.error.message);
        }
        if (incoming.echo_req?.passthrough?.bulkRunId?.startsWith("PATTERN_OU_")) {
            patternBurstOnError(PATTERN_BURST_POU, incoming.error.message);
        }
        if (incoming.echo_req?.passthrough?.bulkRunId?.startsWith("SENTINEL_")) {
            sentinelOnError(incoming.error.message);
        }
        if (incoming.echo_req?.passthrough?.bulkRunId?.startsWith("UNDEREDGE_")) {
            underEdgeOnError(incoming.error.message);
        }
        if (incoming.echo_req?.passthrough?.bulkRunId?.startsWith("RISEFALL_")) {
            rfCooldown = false;
        }
        if (incoming.echo_req?.passthrough?.bulkRunId?.startsWith("BULK_RF_")) {
            brfHandleBuyError(incoming);
        }
        if (incoming.echo_req?.passthrough?.bulkRunId?.startsWith("RUNFLIP_")) {
            flipHandleBuyError(incoming);
        }
        if (incoming.echo_req?.passthrough?.bulkRunId?.startsWith("PBEAST_")) {
            beastHandleBuyError(incoming);
        }
        if (incoming.echo_req?.passthrough?.bulkRunId?.startsWith("MAGIC_")) {
            mrHandleBuyError(incoming);
        }
        if (incoming.echo_req?.passthrough?.bulkRunId?.startsWith("HLPRO_")) {
            hlProHandleBuyError(incoming);
        }
        return;
    }
    if (incoming.msg_type === "topup_virtual") {
        logToConsole("Balance reset successful!", "success-msg");
        optionsWebSocket.send(JSON.stringify({ "balance": 1, "subscribe": 1 }));
    } else if (incoming.msg_type === "balance") {
        updateBalanceUI(incoming.balance);
    }
    if (incoming.msg_type === "active_symbols") {
        populateMarketDropdown(incoming.active_symbols);
    } else if (incoming.msg_type === "tick") {
        trackTickSubscription(incoming);
        handleIncomingTickPacket(incoming.tick);
    } else if (incoming.msg_type === "buy") {
        // Deriv echoes the tag inside echo_req. Pattern, Sentinel, Under Edge and HL Pro cycles use it when needed.
        const echoedTag = incoming.echo_req && incoming.echo_req.passthrough;
        const isTaggedTrade = !!(echoedTag && echoedTag.bulkRunId && /^(PATTERN_(OU|O1U8)|SENTINEL|UNDEREDGE|HLPRO)_/.test(echoedTag.bulkRunId));
        // HL Pro also passes its echoed tag to the ledger so its two legs count as one Session/Challenge batch.
        handlePurchaseReceipt(incoming.buy, incoming.passthrough || (isTaggedTrade ? echoedTag : undefined),
            incoming.passthrough || (echoedTag && echoedTag.bulkRunId && echoedTag.bulkRunId.startsWith("HLPRO_") ? echoedTag : undefined));
    } else if (incoming.msg_type === "proposal_open_contract") {
        patternBurstEarlyUpdate(incoming.proposal_open_contract);
        sentinelEarlyUpdate(incoming.proposal_open_contract);
        underEdgeEarlyUpdate(incoming.proposal_open_contract);
        queueContractUpdate(incoming.proposal_open_contract);
    } else if (incoming.msg_type === "candles") {
        if (incoming.subscription && incoming.subscription.id) candleSubId = incoming.subscription.id;
        handleRfCandleHistory(incoming.candles);
    } else if (incoming.msg_type === "ohlc") {
        if (incoming.subscription && incoming.subscription.id) candleSubId = incoming.subscription.id;
        handleRfOhlcUpdate(incoming.ohlc);
    }
};

    ws.onclose = (ev) => {
        if (ws !== optionsWebSocket) return; // an old socket closing must not kill the current one
        handleSocketDrop(`closed, code ${ev && ev.code}`);
    };
ws.onerror = () => {
    if (ws !== optionsWebSocket) return;
    handleSocketDrop('socket error');
};
}


// Asks for the symbol list and re-asks (up to 3 times) if no valid list arrives, so the dropdown can never stay on "Loading symbols...".
let symbolsRetryTimer = null;
function requestActiveSymbols(ws, attempt = 1) {
    if (symbolsRetryTimer) { clearTimeout(symbolsRetryTimer); symbolsRetryTimer = null; }
    if (!ws || ws !== optionsWebSocket || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ "active_symbols": "brief" }));
    symbolsRetryTimer = setTimeout(() => {
        symbolsRetryTimer = null;
        if (ws !== optionsWebSocket || ws.readyState !== WebSocket.OPEN || marketDropdown.options.length > 1 || (marketDropdown.value && marketDropdown.options.length)) return;
        if (attempt === 1) loadSymbolsFromPublicSocket(ws);   // fallback: Deriv's public market-data socket needs no login
        if (attempt >= 3) { logToConsole("[Stream] Symbol list did not load after 3 requests. Disconnect and connect again.", "error-msg"); return; }
        logToConsole(`[Stream] No symbol list received - asking again (${attempt + 1}/3).`, "system-msg");
        requestActiveSymbols(ws, attempt + 1);
    }, 2000);
}

// Fallback per Deriv docs: active_symbols is public data, served without auth at the /ws/public endpoint.
function loadSymbolsFromPublicSocket(mainWs) {
    let pub;
    try { pub = new WebSocket('wss://api.derivws.com/trading/v1/options/ws/public'); } catch (err) { logToConsole(`[Stream] Public symbol feed failed: ${err.message}`, "error-msg"); return; }
    const done = () => { try { pub.close(); } catch (e) {} };
    const giveUp = setTimeout(done, 10000);
    pub.onopen = () => pub.send(JSON.stringify({ "active_symbols": "brief" }));
    pub.onerror = () => logToConsole("[Stream] Public symbol feed could not connect.", "error-msg");
    pub.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.msg_type !== "active_symbols") return;
        clearTimeout(giveUp); done();
        if (m.error) { logToConsole(`[Stream Error] (public active_symbols) ${m.error.code}: ${m.error.message}`, "error-msg"); return; }
        const list = Array.isArray(m.active_symbols) ? m.active_symbols.filter(x => x && x.underlying_symbol) : [];
        if (!list.length || mainWs !== optionsWebSocket || mainWs.readyState !== WebSocket.OPEN) return;
        if (marketDropdown.options.length > 1) return;   // main socket already delivered
        try {
            populateMarketDropdown(list);
            if (symbolsRetryTimer) { clearTimeout(symbolsRetryTimer); symbolsRetryTimer = null; }
            logToConsole(`[Stream] Loaded ${list.length} symbols (public feed).`, "success-msg");
        } catch (err) { logToConsole(`[Stream] Could not load symbols: ${err.message}`, "error-msg"); }
    };
}

function populateMarketDropdown(symbolsArray) {
    const previousMarket = marketDropdown.value;
    marketDropdown.innerHTML = "";
    symbolsArray.forEach(sym => {
        const symDecimals = decimalsFromPipValue(sym.pip_size) ?? decimalsFromPipValue(sym.pip);
        if (symDecimals !== null) symbolPipDecimals[sym.underlying_symbol] = symDecimals;
        const opt = document.createElement('option');
        opt.value = sym.underlying_symbol;
        opt.textContent = sym.underlying_symbol_name;
        marketDropdown.appendChild(opt);
    });
    if (previousMarket && symbolsArray.some(sym => sym.underlying_symbol === previousMarket)) {
        marketDropdown.value = previousMarket; // reconnect: stay on the market that was running
        subscribeToSymbolTicks(previousMarket);
    } else {
        subscribeToSymbolTicks(symbolsArray[0].underlying_symbol);
    }
}

marketDropdown.addEventListener('change', (e) => {
    if (optionsWebSocket && optionsWebSocket.readyState === WebSocket.OPEN && e.target.value) {
        subscribeToSymbolTicks(e.target.value);
    }
});

// --- LAST DIGIT STATISTICS (percentage of each last digit over the latest N ticks) ---
const digitStatsGrid = document.getElementById('digit-stats-grid');
const digitStatsFoot = document.getElementById('digit-stats-foot');
const digitStatsSizeSelect = document.getElementById('digit-stats-size');
let digitStatDigits = [];       // newest last: last digits of the latest ticks
let digitStatEpochs = [];       // epoch of each entry above (used to avoid double counting)
let digitStatReady = false;     // true once the history for the current market has been merged in
let digitStatPending = [];      // live ticks that arrived while the history was still loading
let digitStatToken = 0;         // ignores history answers that belong to a market we already left
let digitStatSeq = 0;           // bumps on every change to digitStatDigits (cache key for the smart engine)
let digitStatTimer = null;

function digitStatSize() { return parseInt(digitStatsSizeSelect && digitStatsSizeSelect.value, 10) || 1000; }

function renderDigitStats() {
    if (!digitStatsGrid) return;
    if (!digitStatsGrid.children.length) {
        for (let d = 0; d < 10; d++) {
            const cell = document.createElement('div');
            cell.className = 'digit-stat';
            cell.innerHTML = `<div class="digit-stat-box">${d}</div><div class="digit-stat-pct">--</div>`;
            digitStatsGrid.appendChild(cell);
        }
    }
    const total = digitStatDigits.length;
    const counts = new Array(10).fill(0);
    digitStatDigits.forEach(d => counts[d]++);
    let hi = -1, lo = -1;
    if (total > 0) {
        for (let d = 0; d < 10; d++) {
            if (hi < 0 || counts[d] > counts[hi]) hi = d;
            if (lo < 0 || counts[d] < counts[lo]) lo = d;
        }
    }
    const last = total ? digitStatDigits[total - 1] : -1;
    for (let d = 0; d < 10; d++) {
        const cell = digitStatsGrid.children[d];
        const pct = total ? (counts[d] / total) * 100 : null;
        cell.querySelector('.digit-stat-pct').textContent = pct === null ? '--' : `${Number(pct.toFixed(1))}%`;
        cell.classList.toggle('is-high', total > 0 && d === hi && counts[hi] !== counts[lo]);
        cell.classList.toggle('is-low', total > 0 && d === lo && counts[hi] !== counts[lo]);
        cell.classList.toggle('is-last', d === last);
    }
    if (digitStatsFoot) {
        digitStatsFoot.textContent = total
            ? `Based on the last ${total} tick${total === 1 ? '' : 's'}${digitStatReady ? '' : ' (loading history\u2026)'}`
            : 'Waiting for ticks\u2026';
    }
}

function digitStatTrim() {
    const size = digitStatSize();
    if (digitStatDigits.length > size) {
        digitStatDigits.splice(0, digitStatDigits.length - size);
        digitStatEpochs.splice(0, digitStatEpochs.length - size);
    }
}

function digitStatOnTick(lastDigit, epoch) {
    digitStatSeq++;
    if (!digitStatReady) { digitStatPending.push({ d: lastDigit, t: epoch }); }
    else { digitStatDigits.push(lastDigit); digitStatEpochs.push(epoch); digitStatTrim(); }
    renderDigitStats();
}

function digitStatReset() {
    digitStatDigits = []; digitStatEpochs = []; digitStatPending = [];
    digitStatReady = false;
    digitStatToken++;
    digitStatSeq++;
    renderDigitStats();
}

async function digitStatLoadHistory(symbolCode) {
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) return;
    const token = ++digitStatToken;
    digitStatReady = false;
    const r = await hgProposal({ ticks_history: symbolCode, count: digitStatSize(), end: 'latest', style: 'ticks' });
    if (token !== digitStatToken || marketDropdown.value !== symbolCode) return; // user already moved on
    if (!r || r.error || !r.history || !r.history.prices || !r.history.prices.length) {
        logToConsole(`[Digit Stats] ${symbolCode}: history unavailable (${(r && r.error && r.error.message) || 'empty'}). Counting from live ticks only.`, "error-msg");
        digitStatReady = true;
        digitStatPending.forEach(x => { digitStatDigits.push(x.d); digitStatEpochs.push(x.t); });
        digitStatPending = [];
        digitStatTrim(); renderDigitStats();
        return;
    }
    const prices = r.history.prices.map(Number);
    const times = (r.history.times || []).map(Number);
    // Keep trailing zeros: use the market's decimals (feed pip_size, active_symbols, or the most seen).
    let dec = Math.max(decimalsFromPipValue(r.pip_size) ?? 0, symbolPipDecimals[symbolCode] || 0, learnedDecimals[symbolCode] || 0);
    prices.forEach(p => { const sd = (String(p).split('.')[1] || '').length; if (sd > dec) dec = sd; });
    const histDigits = prices.map(p => parseInt(p.toFixed(dec).slice(-1), 10));
    const lastHistEpoch = times.length ? times[times.length - 1] : 0;
    digitStatDigits = histDigits;
    digitStatEpochs = times.length === histDigits.length ? times : histDigits.map(() => 0);
    // Add the live ticks that came in while loading, skipping any the history already contained.
    digitStatPending.forEach(x => { if (x.t > lastHistEpoch) { digitStatDigits.push(x.d); digitStatEpochs.push(x.t); } });
    digitStatPending = [];
    digitStatReady = true;
    digitStatSeq++;
    digitStatTrim();
    renderDigitStats();
}

if (digitStatsSizeSelect) {
    digitStatsSizeSelect.addEventListener('change', () => {
        const sym = marketDropdown.value;
        if (!sym) return;
        digitStatReset();
        digitStatLoadHistory(sym);
    });
}
renderDigitStats();

// --- tick stream switching: forget by id, verify ticks really arrive, retry if not ---
let tickSubId = null;          // id of the live tick subscription
let candleSubId = null;        // id of the live candle subscription
let tickWatchdog = null;
let tickRetryCount = 0;
let tickSubscribedSymbol = null;
let tickReceivedForSymbol = false;
let candleSetupTimer = null;
const TICK_WATCHDOG_MS = 4000;
const TICK_MAX_RETRIES = 4;

function trackTickSubscription(incoming) {
    const subId = incoming.subscription && incoming.subscription.id;
    const sym = incoming.tick && (incoming.tick.symbol || incoming.tick.underlying_symbol);
    if (!subId) return;
    if (sym && sym !== marketDropdown.value) {
        // A leftover subscription from a market we already left: cancel it so they never pile up.
        if (optionsWebSocket && optionsWebSocket.readyState === WebSocket.OPEN) optionsWebSocket.send(JSON.stringify({ "forget": subId }));
        return;
    }
    tickSubId = subId;
    tickReceivedForSymbol = true;
    tickRetryCount = 0;
    if (tickWatchdog) { clearTimeout(tickWatchdog); tickWatchdog = null; }
}

function forgetTickStream() {
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) return;
    if (tickSubId) optionsWebSocket.send(JSON.stringify({ "forget": tickSubId }));
    else optionsWebSocket.send(JSON.stringify({ "forget_all": ["ticks"] }));
    tickSubId = null;
}

function scheduleTickRetry(reason) {
    if (tickWatchdog) clearTimeout(tickWatchdog);
    if (tickRetryCount >= TICK_MAX_RETRIES) {
        logToConsole(`[Stream] ${tickSubscribedSymbol}: no ticks after ${TICK_MAX_RETRIES} retries (${reason}). Pick the market again or reconnect.`, "error-msg");
        return;
    }
    tickWatchdog = setTimeout(() => {
        const sym = marketDropdown.value;
        if (!sym || tickReceivedForSymbol || !optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) return;
        tickRetryCount++;
        logToConsole(`[Stream] ${sym}: ${reason} - retrying subscription (${tickRetryCount}/${TICK_MAX_RETRIES}).`, "system-msg");
        forgetTickStream();
        optionsWebSocket.send(JSON.stringify({ "ticks": sym, "subscribe": 1 }));
        scheduleTickRetry("no ticks received");
    }, tickRetryCount === 0 && reason !== "no ticks received" && reason !== "no ticks yet" ? 800 : TICK_WATCHDOG_MS);
}

function subscribeToSymbolTicks(symbolCode) {
    if (!optionsWebSocket) return;
    forgetTickStream();
    optionsWebSocket.send(JSON.stringify({ "ticks": symbolCode, "subscribe": 1 }));
    tickSubscribedSymbol = symbolCode;
    tickReceivedForSymbol = false;
    tickRetryCount = 0;
    scheduleTickRetry("no ticks yet");
    recentDigitHistory = [];
    recentDigitHistoryPOU = [];
    digitFrequencyWindow = [];
    digitWarmupTicks = 0;
    rfPriceHistory = [];
    pkOnSymbolChange();
    if (rfSignalBadge) { rfSignalBadge.textContent = "Warming up\u2026"; rfSignalBadge.className = "system-msg"; }
    digitStatReset();
    if (digitStatTimer) clearTimeout(digitStatTimer);
    digitStatTimer = setTimeout(() => { if (marketDropdown.value === symbolCode) digitStatLoadHistory(symbolCode); }, 900);
    // Candles are started a moment AFTER the tick stream so a candle problem can never block the ticks.
    if (candleSetupTimer) clearTimeout(candleSetupTimer);
    candleSetupTimer = setTimeout(() => { if (marketDropdown.value === symbolCode) maybeSetupRfCandles(symbolCode); }, 600);
}

// --- AUTO ENGINE RUNNER AND TICK PROCESSING ---
function handleIncomingTickPacket(tickData) {
    if (!tickData || !tickData.quote) return;
    const tickSymbol = tickData.symbol || tickData.underlying_symbol;
    if (tickSymbol && marketDropdown.value && tickSymbol !== marketDropdown.value) return;
    // Read the TRUE last digit (keeps trailing zeros: 1234.4 on a 2-decimal market is "1234.40").
    const digitKey = tickSymbol || marketDropdown.value;
    const knownDecimals = decimalsFromPipValue(tickData.pip_size)
        ?? decimalsFromPipValue(tickData.pip)
        ?? symbolPipDecimals[digitKey]
        ?? null;
    const rawQuote = String(tickData.quote);
    const seenDecimals = rawQuote.includes('.') ? rawQuote.split('.')[1].length : 0;
    learnedDecimals[digitKey] = Math.max(learnedDecimals[digitKey] || 0, seenDecimals);
    const decimals = Math.max(knownDecimals ?? 0, learnedDecimals[digitKey]);
    if (loggedDecimals[digitKey] !== decimals) {
        loggedDecimals[digitKey] = decimals;
        logToConsole(`[Digits] ${digitKey}: reading last digit at ${decimals} decimals (${knownDecimals !== null ? "from feed" : "learned from ticks"}).`, "system-msg");
    }
    // With no pip info from the feed, spend the first 2 ticks learning the decimals so a
    // trailing-zero tick can never be misread and trigger a trade.
    if (knownDecimals === null && digitWarmupTicks < 2) { digitWarmupTicks++; return; }
    const priceString = Number(tickData.quote).toFixed(decimals);
    const lastDigit = parseInt(priceString.charAt(priceString.length - 1), 10);

    recentDigitHistory.push(lastDigit);
    if (recentDigitHistory.length > 2) recentDigitHistory.shift();
    recentDigitHistoryPOU.push(lastDigit);
    {
        const keepPOU = Math.max(2, ...DIGIT_PATTERNS.map(p => p.digits.length));
        while (recentDigitHistoryPOU.length > keepPOU) recentDigitHistoryPOU.shift();
    }
    recentDigitHistoryPO18.push(lastDigit);
    if (recentDigitHistoryPO18.length > 2) recentDigitHistoryPO18.shift();
    recentDigitHistoryHG.push(lastDigit);
    if (recentDigitHistoryHG.length > 3) recentDigitHistoryHG.shift();
    digitStatOnTick(lastDigit, Number(tickData.epoch));

    pkOnTick(Number(tickData.quote), Number(tickData.epoch), lastDigit);
    updateRiseFallSignal(Number(tickData.quote), Number(tickData.epoch));
    brfTrendOnTick(Number(tickData.quote), tickSymbol || marketDropdown.value);
    hlProOnTick(Number(tickData.quote), tickSymbol || marketDropdown.value);
    if (typeof brfCdTick === 'function') brfCdTick(Number(tickData.epoch));
    patternBurstOnTick(lastDigit, Number(tickData.epoch));
    sentinelOnTick(lastDigit);
    underEdgeOnTick(lastDigit);

    digitFrequencyWindow.push(lastDigit);
    if (digitFrequencyWindow.length > HOT_DIGIT_WINDOW_SIZE) digitFrequencyWindow.shift();
    if (predictedDigitTNDisplay && autoPredictTN && autoPredictTN.checked) {
        const hotDigit = getHotDigit();
        predictedDigitTNDisplay.value = hotDigit === null ? '--' : hotDigit;
    }

    let patternFired = false;
    let stopAutoPOU = false;
    let patternMatch = null;

    if (!isTradingLocked()) {
        if (isAutoTradingPOU && !patternCooldown) {
            const maxAllowed = parseInt(maxTradesPOUInput.value, 10) || 10;
            if (totalTradesExecutedPOU + patternBurstSize(PATTERN_BURST_POU) > maxAllowed) { // each trigger fires a whole burst
                stopAutoPOU = true;
            } else {
                const match = matchDigitPattern(recentDigitHistoryPOU);
                if (match) {
                    patternMatch = match;
                    patternFired = executePatternOverUnder(match) !== false;
                    recentDigitHistory = [];
                    recentDigitHistoryPOU = [];
                }
            }
        }

        patternRecoveryOnTick(lastDigit);
        handlePatternO1U8Tick();
        handleRiseFallAutoTick();
        handleHedgeTick();
        handleBulkRfTick();
        handleFlipTick();
        handleBeastTick();
        handleMagicTick();

        if (isBulkOver2Armed && !bulkOver2Cooldown) {
            const isDoubleMode = triggerModeOver2Select && triggerModeOver2Select.value === 'double';
            if (isDoubleMode) {
                const digitA = parseInt(triggerDigitOver2Input.value, 10);
                const digitB = parseInt(triggerDigit2Over2Input.value, 10);
                if (matchConsecutivePair(recentDigitHistory, digitA, digitB)) {
                    fireBulkOver2Batch();
                    recentDigitHistory = [];
                }
            } else {
                const triggerDigit = parseInt(triggerDigitOver2Input.value, 10);
                if (lastDigit === triggerDigit) {
                    fireBulkOver2Batch();
                }
            }
        }

        if (isAutoTradingEO) {
            const isEven = lastDigit % 2 === 0;
            const selectedMode = strategyModeEO.value;
            if ((selectedMode === "DIGITEVEN" && isEven) || (selectedMode === "DIGITODD" && !isEven)) {
                executeContractEO();
            }
        }
        else if (isAutoTradingOU && !autoBulkCooldown) {
            const usePatternTriggerOU = patternTriggerOUCheckbox && patternTriggerOUCheckbox.checked;
            const useSingleTriggerOU = singleTriggerOUCheckbox && singleTriggerOUCheckbox.checked;
            const useSmartOU = typeof ouSmartActive === 'function' && ouSmartActive();
            const useAutoOU = typeof ouAutoActive === 'function' && ouAutoActive();
            let ouShouldFire = true;
            let ouSmartFire = null;
            let ouAutoFire = null;

            if (useAutoOU) {
                // Full auto decision: the engine picks the leg(s) and the moment, every tick.
                ouAutoFire = ouAutoShouldFire();
                ouShouldFire = !!ouAutoFire;
                if (ouShouldFire) { ouPatternMatchLabel = 'full auto'; recentDigitHistory = []; }
            } else if (useSmartOU) {
                // Smart decision: the data picks single-digit or two-digit triggers; fire only when the chosen trigger just occurred.
                ouSmartFire = ouSmartShouldFire(lastDigit);
                ouShouldFire = !!ouSmartFire;
                if (ouShouldFire) { ouPatternMatchLabel = ouSmartFire.label; recentDigitHistory = []; }
            } else if (useSingleTriggerOU) {
                // Wait for a single OVER or UNDER digit: fire on the first tick whose last digit matches either one.
                ouShouldFire = OU_SINGLE_TRIGGER_DIGITS.includes(lastDigit);
                if (ouShouldFire) {
                    ouPatternMatchLabel = `${lastDigit}`;
                    recentDigitHistory = [];
                }
            } else if (usePatternTriggerOU) {
                const overDigit = parseInt(predOverInput.value, 10);
                const underDigit = parseInt(predUnderInput.value, 10);
                ouShouldFire = matchOUTriggerPair(recentDigitHistory, overDigit, underDigit);
                if (ouShouldFire) {
                    ouPatternMatchLabel = `${recentDigitHistory[0]} \u2192 ${recentDigitHistory[1]}`;
                    recentDigitHistory = [];
                }
            }

            if (ouShouldFire) {
                // A single fire now sends the whole batch of Over/Under pairs on this tick, so just fire once and stop.
                executeBulkOverUnderPair();

                const durationTicks = parseInt(tradeDurationOU.value, 10);
                autoBulkCooldown = true;
                btnBuyOU.disabled = true;
                if (useAutoOU) ouAutoCooldownUntil = Date.now() + (durationTicks * 2000) + 1200;

                setTimeout(() => {
                    autoBulkCooldown = false;
                    if (!isAutoTradingOU) btnBuyOU.disabled = false;
                }, (durationTicks * 2000) + 1200);

                logToConsole(useAutoOU ? ouAutoLogText(ouAutoFire) : useSmartOU
                    ? (ouSmartFire.proven
                        ? `[Bulk Auto Triggered] Smart decision: ${ouSmartFire.label} just occurred. ${ouSmartFire.res.reasons[0]}. Firing full pair batch on this tick...`
                        : `[Bulk Auto Triggered] ${ouSmartFire.label} just occurred. No trigger was proven, so this is the opt-in fallback trade (expected ${(ouSmartFire.res.baseMean * 100).toFixed(1)}% per round at current payouts). Firing full pair batch on this tick...`)
                    : useSingleTriggerOU
                    ? `[Bulk Auto Triggered] Digit ${ouPatternMatchLabel} appeared (waiting for your OVER ${predOverInput.value} or UNDER ${predUnderInput.value}) \u2014 firing full pair batch on this tick...`
                    : usePatternTriggerOU
                    ? `[Bulk Auto Triggered] Pattern matched (${ouPatternMatchLabel}) \u2014 firing full pair batch on this tick...`
                    : `[Bulk Auto Triggered] Firing full pair batch on this tick...`, "system-msg");

                const useLoopModeOU = loopUntilTargetOUCheckbox && loopUntilTargetOUCheckbox.checked;
                if (useAutoOU) {
                    // Full auto stays armed; Take-Profit / Stop-Loss, the session target or the Stop button end it.
                } else if (useLoopModeOU) {
                    ouLoopCycleCount++;
                    if (ouLoopCycleCountDisplay) ouLoopCycleCountDisplay.textContent = ouLoopCycleCount;
                    logToConsole(`[Loop Mode] Bulk OU cycle ${ouLoopCycleCount} fired. Continuing until session target is hit...`, "system-msg");
                    // Stay armed - isAutoTradingOU remains true, so the next qualifying tick fires again.
                    // haltAllAutoModes() will call toggleAutoOU(false) automatically once the session target is reached.
                } else {
                    toggleAutoOU(false);
                }
            }
        }

        else if (isAutoTradingOUD && !autoBulkCooldownOUD) {
            // Same pattern as Bulk Over/Under: fire the whole pair batch once on this tick, then auto-stop.
            executeBulkOnlyUpsDownsPair();

            const durationTicksOUD = Math.max(2, parseInt(tradeDurationOUD.value, 10) || 2);
            autoBulkCooldownOUD = true;
            btnBuyOUD.disabled = true;

            setTimeout(() => {
                autoBulkCooldownOUD = false;
                if (!isAutoTradingOUD) btnBuyOUD.disabled = false;
            }, (durationTicksOUD * 2000) + 1200);

            logToConsole(`[Bulk Auto Triggered] Firing full Only Ups/Only Downs pair batch on this tick...`, "system-msg");

            const useLoopModeOUD = loopUntilTargetOUDCheckbox && loopUntilTargetOUDCheckbox.checked;
            if (useLoopModeOUD) {
                oudLoopCycleCount++;
                if (oudLoopCycleCountDisplay) oudLoopCycleCountDisplay.textContent = oudLoopCycleCount;
                logToConsole(`[Loop Mode] Bulk OUD cycle ${oudLoopCycleCount} fired. Continuing until session target is hit...`, "system-msg");
            } else {
                toggleAutoOUD(false);
            }
        }
    }

    // --- COLD PATH: pure display work, safe to run after the trade is sent.
    liveTickValue.textContent = priceString;
    liveDigitValue.textContent = lastDigit;
    updateHedgeSignalUI();
    pkRenderOnTick();
    if (patternDigitHistoryDisplay) {
        patternDigitHistoryDisplay.textContent = recentDigitHistoryPOU.join(' ') || '--';
    }
    if (po18DigitHistoryDisplay) {
        po18DigitHistoryDisplay.textContent = recentDigitHistoryPO18.join(' ') || '--';
    }
    if (ouPatternDigitHistoryDisplay && isAutoTradingOU && ((patternTriggerOUCheckbox && patternTriggerOUCheckbox.checked) || (singleTriggerOUCheckbox && singleTriggerOUCheckbox.checked))) {
        ouPatternDigitHistoryDisplay.textContent = recentDigitHistory.join(' ') || '--';
    }
    if (ouPatternMatchLabel && ouPatternLastMatchDisplay) {
        ouPatternLastMatchDisplay.textContent = `${ouPatternMatchLabel} @ ${new Date().toLocaleTimeString()}`;
        ouPatternMatchLabel = null;
    }
    if (stopAutoPOU) {
        logToConsole(`[Pattern OU] Max trade cap reached (${totalTradesExecutedPOU}/${parseInt(maxTradesPOUInput.value, 10) || 10}). Stopping execution.`, "system-msg");
        toggleAutoPOU(false);
    }
    if (patternFired && patternMatch) {
        logToConsole(`[Pattern OU] Detected pattern -> firing ${patternMatch.label}`, "success-msg");
        if (patternLastMatchDisplay) patternLastMatchDisplay.textContent = `${patternMatch.label} @ ${new Date().toLocaleTimeString()}`;
    }
}

// --- CONTRACT ORDER PLACEMENT CONTROLLERS ---
function executeContractEO() {
    if (isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        return;
    }
    if (!optionsWebSocket) return;
    const symbol = marketDropdown.value;
    const stake = parseFloat(tradeStakeEO.value);
    
    const payload = {
        "buy": "1",
        "price": stake,
        "subscribe": 1,
        "parameters": {
            "amount": stake,
            "basis": "stake",
            "contract_type": strategyModeEO.value,
            "currency": currencyText.textContent || "USD",
            "duration": parseInt(tradeDurationEO.value, 10),
            "duration_unit": "t",
            "underlying_symbol": symbol
        }
    };
    logToConsole(`Sending EO Order: $${stake}...`);
    optionsWebSocket.send(JSON.stringify(payload));
}

function executeBulkOverUnderPair(legs) {
    legs = (legs === 'over' || legs === 'under') ? legs : 'both';    // a button click passes an event object, so anything else means the full pair
    const legCount = legs === 'both' ? 2 : 1;
    if (isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        return;
    }
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) {
        logToConsole("Error: Real-time stream must be connected before running trades.", "error-msg");
        return;
    }
    
    const symbol = marketDropdown.value;
    const stake = parseFloat(tradeStakeOU.value);
    const duration = parseInt(tradeDurationOU.value, 10);
    const currency = currencyText.textContent || "USD";
    
    const overDigit = predOverInput.value.toString();
    const underDigit = predUnderInput.value.toString();
    const batchSize = parseInt(maxTradesOUInput.value, 10) || 1; // Max Trades Run Cap now doubles as "repeat the pair this many times on this same tick", same pattern as Bulk Over 2's contracts-per-trigger
    const bulkRunToken = "BULK_" + Date.now();
    challengeBatchExpectedCounts[bulkRunToken] = batchSize * legCount;
    batchSyncExpected[bulkRunToken] = batchSize * legCount;

    // Serialize each side once; the hot loop below is nothing but socket sends.
    const buildPayload = (contractType, barrier) => JSON.stringify({
        "buy": 1,
        "price": stake,
        "subscribe": 1,
        "parameters": {
            "amount": stake,
            "basis": "stake",
            "contract_type": contractType,
            "currency": currency,
            "duration": duration,
            "duration_unit": "t",
            "underlying_symbol": symbol,
            "barrier": barrier
        },
        "passthrough": { "bulkRunId": bulkRunToken }
    });
    const overPayload = buildPayload("DIGITOVER", overDigit);
    const underPayload = buildPayload("DIGITUNDER", underDigit);

    const sendStart = performance.now();
    for (let i = 0; i < batchSize; i++) {
        if (legs !== 'under') optionsWebSocket.send(overPayload);
        if (legs !== 'over') optionsWebSocket.send(underPayload);
    }
    const sendMs = (performance.now() - sendStart).toFixed(1);

    totalTradesExecutedOU += batchSize * legCount;

    logToConsole(`[${bulkRunToken}] Fired ${legs === 'both' ? `${batchSize} pairs: Over ${overDigit} + Under ${underDigit}` : legs === 'over' ? `${batchSize} Over ${overDigit} contract(s)` : `${batchSize} Under ${underDigit} contract(s)`} (${batchSize * legCount} contracts) on this tick. (send loop ${sendMs} ms)`, "success-msg");
}

function executeBulkOnlyUpsDownsPair() {
    if (isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        return;
    }
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) {
        logToConsole("Error: Real-time stream must be connected before running trades.", "error-msg");
        return;
    }

    const symbol = marketDropdown.value;
    const stake = parseFloat(tradeStakeOUD.value);
    const requestedDuration = parseInt(tradeDurationOUD.value, 10);
    const duration = Math.max(2, requestedDuration || 2); // Only Ups/Only Downs minimum is 2 ticks
    if (duration !== requestedDuration) {
        logToConsole(`[OUD] Duration set to ${duration} ticks (minimum for Only Ups/Only Downs).`, "system-msg");
    }
    const currency = currencyText.textContent || "USD";
    const batchSize = parseInt(maxTradesOUDInput.value, 10) || 1;
    const bulkRunToken = "BULK_OUD_" + Date.now();
    challengeBatchExpectedCounts[bulkRunToken] = batchSize * 2;
    batchSyncExpected[bulkRunToken] = batchSize * 2;

    // Serialize each side once; the hot loop below is nothing but socket sends.
    const buildPayload = (contractType) => JSON.stringify({
        "buy": 1,
        "price": stake,
        "subscribe": 1,
        "parameters": {
            "amount": stake,
            "basis": "stake",
            "contract_type": contractType,
            "currency": currency,
            "duration": duration,
            "duration_unit": "t",
            "underlying_symbol": symbol
        },
        "passthrough": { "bulkRunId": bulkRunToken }
    });
    const highPayload = buildPayload("RUNHIGH");
    const lowPayload = buildPayload("RUNLOW");

    const sendStart = performance.now();
    for (let i = 0; i < batchSize; i++) {
        optionsWebSocket.send(highPayload);
        optionsWebSocket.send(lowPayload);
    }
    const sendMs = (performance.now() - sendStart).toFixed(1);

    totalTradesExecutedOUD += batchSize * 2;

    logToConsole(`[${bulkRunToken}] Fired ${batchSize} Only Ups/Only Downs pairs (${batchSize * 2} contracts) on this tick. (send loop ${sendMs} ms)`, "success-msg");
}

// A pattern match now starts a 2-trade burst (see the PATTERN BURST ENGINE below).
function executePatternOverUnder(match) {
    return patternBurstStart(PATTERN_BURST_POU, match);
}

btnToggleAutoPOU.addEventListener('click', () => toggleAutoPOU(!isAutoTradingPOU));
function toggleAutoPOU(state) {
    if (state && isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        return;
    }
    isAutoTradingPOU = state;
    btnToggleAutoPOU.textContent = state ? "Stop Pattern Auto-Mode" : "Start Pattern Auto-Mode";
    btnToggleAutoPOU.classList.toggle('stream-active', state);

    tradeStakePOU.disabled = state;
    tradeDurationPOU.disabled = state;
    maxTradesPOUInput.disabled = state;
    if (PATTERN_BURST_POU.differsInput) PATTERN_BURST_POU.differsInput.disabled = state;
    patternRecoveryLockInputs(PATTERN_BURST_POU, state);

    if (state) {
        patternBurstReset(PATTERN_BURST_POU);
        totalTradesExecutedPOU = 0;
        recentDigitHistory = [];
        recentDigitHistoryPOU = [];
        if (patternLastMatchDisplay) patternLastMatchDisplay.textContent = "None";
        logToConsole(`Pattern Auto-Mode Started. Cap Target: ${maxTradesPOUInput.value} trades (per trigger: the pattern's Over/Under, then ${patternBurstDiffersRuns(PATTERN_BURST_POU)} Differs runs on its barrier digit). Watching for ${DIGIT_PATTERNS[0].digits.join('/')} (Over 2) and ${DIGIT_PATTERNS[1].digits.join('/')} (Under 7) sequences - triggers can be changed any time...`, "success-msg");
    } else {
        logToConsole("Pattern Auto-Mode Stopped.");
    }
}

// --- PATTERN OVER 1 / UNDER 8 ---
// The same digit twice in a row: 0,0 or 1,1 -> Over 1.   8,8 or 9,9 -> Under 8.
const btnToggleAutoPO18 = document.getElementById('btn-toggle-auto-po18');
const tradeStakePO18 = document.getElementById('trade-stake-po18');
const tradeDurationPO18 = document.getElementById('trade-duration-po18');
const maxTradesPO18Input = document.getElementById('max-trades-po18');
const po18DigitHistoryDisplay = document.getElementById('po18-digit-history');
const po18LastMatchDisplay = document.getElementById('po18-last-match');

const DIGIT_PATTERNS_O1U8 = [
    { digits: [0, 1], contract_type: 'DIGITOVER', barrier: '1', label: 'Over 1 (0,0 or 1,1 pattern)' },
    { digits: [8, 9], contract_type: 'DIGITUNDER', barrier: '8', label: 'Under 8 (8,8 or 9,9 pattern)' }
];

function matchDigitPatternO1U8(history) {
    if (history.length < 2) return null;
    const [a, b] = history;
    // Both ticks must be the SAME digit, and that digit must be one of the pattern's digits.
    if (a !== b) return null;
    return DIGIT_PATTERNS_O1U8.find(p => p.digits.includes(a)) || null;
}

// --- ADJUSTABLE PATTERN TRIGGERS ---
// The trigger digits for both pattern tabs are editable at any time (also while auto-mode is running);
// the matchers above read the arrays below, which are refreshed whenever a trigger box changes.
//   Pattern Over/Under:   a PAIR of digits per side, matched back-to-back in either order (default 2,0 -> Over 2; 7,9 -> Under 7)
//   Over 1 / Under 8:     a LIST of digits per side, each matched as the same digit twice in a row (default 0,1 -> Over 1; 8,9 -> Under 8)
function parseTriggerDigits(input) {
    return ((input && input.value) || '').match(/\d/g)?.map(Number) || [];
}

function fmtSeqTrigger(d) {
    if (d.length === 1) return `${d[0]}`;
    if (d.length === 2) return `${d[0]}\u2194${d[1]}`;
    return `${d.join('\u2192')} (or reversed)`;
}

function refreshPatternTriggers(source) {
    const specs = [
        { id: 'trigger-pou-over',   target: DIGIT_PATTERNS[0],       pair: true,  name: 'Over 2',  fmt: fmtSeqTrigger },
        { id: 'trigger-pou-under',  target: DIGIT_PATTERNS[1],       pair: true,  name: 'Under 7', fmt: fmtSeqTrigger },
        { id: 'trigger-po18-over',  target: DIGIT_PATTERNS_O1U8[0],  pair: false, name: 'Over 1',  fmt: d => `${d.join(',')} twice in a row` },
        { id: 'trigger-po18-under', target: DIGIT_PATTERNS_O1U8[1],  pair: false, name: 'Under 8', fmt: d => `${d.join(',')} twice in a row` }
    ];
    for (const sp of specs) {
        if (source && source.id !== sp.id) continue;
        const input = document.getElementById(sp.id);
        if (!input) continue;
        const digits = [...new Set(parseTriggerDigits(input))];
        const raw = parseTriggerDigits(input);
        const valid = sp.pair ? (raw.length >= 1 && raw.length <= 8) : digits.length >= 1;
        input.style.outline = valid ? '' : '2px solid var(--accent-red)';
        input.title = valid ? input.title : (sp.pair ? 'Enter 1 to 8 digits, e.g. 2 or 2,0 or 2,0,5 - keeping the previous trigger until fixed' : 'Enter at least one digit, e.g. 0,1 - keeping the previous trigger until fixed');
        if (!valid) continue;
        const next = sp.pair ? raw : digits;
        const changed = sp.target.digits.join(',') !== next.join(',');
        sp.target.digits = next;
        sp.target.label = `${sp.name} (${sp.fmt(next)} pattern)`;
        if (changed && source) logToConsole(`[Trigger] ${sp.name} trigger is now ${sp.fmt(next)}.`, "system-msg");
    }
}
['trigger-pou-over', 'trigger-pou-under', 'trigger-po18-over', 'trigger-po18-under'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', () => refreshPatternTriggers(el));
});
refreshPatternTriggers();

function handlePatternO1U8Tick() {
    if (!isAutoTradingPO18 || patternO1U8Cooldown) return;

    const maxAllowed = parseInt(maxTradesPO18Input.value, 10) || 10;
    if (totalTradesExecutedPO18 + patternBurstSize(PATTERN_BURST_PO18) > maxAllowed) { // each trigger fires a whole burst
        logToConsole(`[Pattern O1U8] Max trade cap reached (${totalTradesExecutedPO18}/${maxAllowed}). Stopping execution.`, "system-msg");
        toggleAutoPO18(false);
        return;
    }

    const match = matchDigitPatternO1U8(recentDigitHistoryPO18);
    if (!match) return;

    const started = executePatternO1U8(match);
    recentDigitHistoryPO18 = [];
    if (started === false) return;
    logToConsole(`[Pattern O1U8] Detected pattern -> firing ${match.label} (Over/Under, then Differs runs)`, "success-msg");
    if (po18LastMatchDisplay) po18LastMatchDisplay.textContent = `${match.label} @ ${new Date().toLocaleTimeString()}`;
}

// A pattern match now starts a 2-trade burst (see the PATTERN BURST ENGINE below).
function executePatternO1U8(match) {
    return patternBurstStart(PATTERN_BURST_PO18, match);
}

if (btnToggleAutoPO18) btnToggleAutoPO18.addEventListener('click', () => toggleAutoPO18(!isAutoTradingPO18));
function toggleAutoPO18(state) {
    if (!btnToggleAutoPO18) return;
    if (state && isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        return;
    }
    isAutoTradingPO18 = state;
    btnToggleAutoPO18.textContent = state ? "Stop Over 1 / Under 8 Auto-Mode" : "Start Over 1 / Under 8 Auto-Mode";
    btnToggleAutoPO18.classList.toggle('stream-active', state);

    tradeStakePO18.disabled = state;
    tradeDurationPO18.disabled = state;
    maxTradesPO18Input.disabled = state;
    if (PATTERN_BURST_PO18.differsInput) PATTERN_BURST_PO18.differsInput.disabled = state;
    patternRecoveryLockInputs(PATTERN_BURST_PO18, state);

    if (state) {
        patternBurstReset(PATTERN_BURST_PO18);
        totalTradesExecutedPO18 = 0;
        recentDigitHistoryPO18 = [];
        if (po18LastMatchDisplay) po18LastMatchDisplay.textContent = "None";
        logToConsole(`Over 1 / Under 8 Auto-Mode Started. Cap Target: ${maxTradesPO18Input.value} trades (per trigger: the pattern's Over/Under, then ${patternBurstDiffersRuns(PATTERN_BURST_PO18)} Differs runs on its barrier digit). Watching for ${DIGIT_PATTERNS_O1U8[0].digits.join(',')} twice in a row (Over 1) and ${DIGIT_PATTERNS_O1U8[1].digits.join(',')} twice in a row (Under 8) - triggers can be changed any time...`, "success-msg");
    } else {
        logToConsole("Over 1 / Under 8 Auto-Mode Stopped.");
    }
}

// --- PATTERN BURST ENGINE (shared by Pattern Over/Under and Over 1 / Under 8) ---
// When a pattern appears it fires a burst of trades back-to-back, then stops and waits for the
// next pattern. Trade 1 is the pattern's Over/Under; the following trades are Differs runs
// (default 2) on that same barrier digit (Over 2 -> Differs 2, Under 7 -> Differs 7,
// Over 1 -> Differs 1, Under 8 -> Differs 8).
// Each next trade is sent the instant the previous one settles (the settlement message is picked
// up straight from the socket, before any logging/ledger work), so it enters on the very next
// tick. The log then reports whether it really did. Each next trade has a compounded
// stake: stake 2 = stake 1 + trade 1's profit/loss, never below the base stake (so a loss
// simply repeats the base stake, a win rolls the profit into trade 2).
const PATTERN_BURST_POU = {
    tag: 'Pattern OU', prefix: 'PATTERN_OU_',
    stakeInput: tradeStakePOU, durationInput: tradeDurationPOU, maxInput: maxTradesPOUInput,
    differsInput: document.getElementById('differs-runs-pou'),
    differsDigitInput: document.getElementById('differs-digit-pou'),
    recIds: { on: 'rec-on-pou', strike: 'rec-strike-pou', mult: 'rec-mult-pou', cap: 'rec-cap-pou' },
    isAuto: () => isAutoTradingPOU,
    setCooldown: (v) => { patternCooldown = v; },
    addTotal: (n) => { totalTradesExecutedPOU += n; },
    getTotal: () => totalTradesExecutedPOU,
    state: null, rec: null, watchdog: null
};
const PATTERN_BURST_PO18 = {
    tag: 'Pattern O1U8', prefix: 'PATTERN_O1U8_',
    stakeInput: tradeStakePO18, durationInput: tradeDurationPO18, maxInput: maxTradesPO18Input,
    differsInput: document.getElementById('differs-runs-po18'),
    recIds: { on: 'rec-on-po18', strike: 'rec-strike-po18', mult: 'rec-mult-po18', cap: 'rec-cap-po18' },
    isAuto: () => isAutoTradingPO18,
    setCooldown: (v) => { patternO1U8Cooldown = v; },
    addTotal: (n) => { totalTradesExecutedPO18 += n; },
    getTotal: () => totalTradesExecutedPO18,
    state: null, rec: null, watchdog: null
};

// Watchdog with sync: a missing result is NOT proof the trade is gone (Deriv keeps it running and syncs it
// back, like reopening the tab). So: while the stream is down/reconnecting keep waiting; when it is up, ask the
// server once for that contract's status; only then give up and release the burst/recovery as before.
function patternArmWatchdog(b, ms, isActive, getContractId, giveUp) {
    clearTimeout(b.watchdog);
    let waits = 0;
    let polled = false;
    const check = () => {
        if (!isActive()) return;
        const streamUp = !wsIsReconnecting && optionsWebSocket && optionsWebSocket.readyState === WebSocket.OPEN;
        if (!streamUp && waits < 6) {
            waits += 1;
            b.watchdog = setTimeout(check, 15000);
            return;
        }
        const id = getContractId();
        if (streamUp && id && !polled) {
            polled = true;
            logToConsole(`[${b.tag}] No result yet for contract ${id} - asking the server for its status.`, "warning-msg");
            optionsWebSocket.send(JSON.stringify({ "proposal_open_contract": 1, "contract_id": id, "subscribe": 1 }));
            b.watchdog = setTimeout(check, 8000);
            return;
        }
        giveUp();
    };
    b.watchdog = setTimeout(check, ms);
}

// Optional manual Differs digit (0-9). Blank/invalid = null = the old behaviour (Differs on the pattern's barrier digit).
const PATTERN_DIFFERS_MAX_WAIT_TICKS = 100;
function patternBurstDiffersDigit(b) {
    const raw = b.differsDigitInput ? String(b.differsDigitInput.value).trim() : '';
    if (raw === '') return null;
    const n = parseInt(raw, 10);
    return Number.isInteger(n) && n >= 0 && n <= 9 ? n : null;
}

// Runs on every tick. When a burst is waiting for its Differs digit to be touched, the buy leaves from right
// here, the instant that digit prints, so the contract enters on the very next tick.
function patternBurstOnTick(digit, epoch) {
    for (const b of [PATTERN_BURST_POU, PATTERN_BURST_PO18]) {
        const s = b.state;
        if (!s || !s.waiting) continue;
        const w = s.waiting;
        if (!b.isAuto()) {
            patternBurstEnd(b, "Auto-mode was stopped - not firing the rest of the burst.");
            continue;
        }
        if (digit === w.digit) {
            s.waiting = null;
            s.exitTime = Number(epoch) || s.exitTime; // entry is checked against the touch tick
            s.touchDigit = w.digit;
            logToConsole(`[${b.tag}] Digit ${w.digit} touched (${w.ticks + 1} tick(s) waited) - buying Differs ${w.digit} now.`, "success-msg");
            patternBurstFire(b, w.stake, w.digit);
        } else {
            w.ticks += 1;
            if (w.ticks >= PATTERN_DIFFERS_MAX_WAIT_TICKS) {
                patternBurstEnd(b, `Digit ${w.digit} did not appear in ${PATTERN_DIFFERS_MAX_WAIT_TICKS} ticks - burst cancelled, waiting for the next pattern.`, "error-msg");
            }
        }
    }
}

function patternBurstDiffersRuns(b) {
    const n = parseInt(b.differsInput && b.differsInput.value, 10);
    return Math.min(5, Math.max(1, Number.isFinite(n) ? n : 2));
}
function patternBurstSize(b) { return 1 + patternBurstDiffersRuns(b); }

function patternBurstReset(b) {
    clearTimeout(b.watchdog);
    b.watchdog = null;
    b.state = null;
    b.rec = null;
    b.setCooldown(false);
}

function patternBurstEnd(b, message, cls) {
    const s = b.state;
    patternBurstReset(b);
    if (message) logToConsole(`[${b.tag}] ${message}`, cls || "system-msg");
    return s;
}

function patternBurstStart(b, match) {
    if (isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        return false;
    }
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) {
        logToConsole("Error: Real-time stream must be connected before running trades.", "error-msg");
        return false;
    }
    const base = Math.round(parseFloat(b.stakeInput.value) * 100) / 100;
    if (!(base > 0)) {
        logToConsole(`[${b.tag}] Enter a stake above 0.`, "error-msg");
        return false;
    }
    b.state = { match, base, step: 0, total: patternBurstSize(b), stake: base, net: 0, token: null, contractId: null, exitTime: null, checked: true, waiting: null, touchDigit: null };
    b.setCooldown(true);
    if (!patternBurstFire(b, base)) {
        patternBurstReset(b);
        return false;
    }
    return true;
}

function patternBurstFire(b, stake, differsDigit) {
    const s = b.state;
    if (!s) return false;
    if (isTradingLocked()) {
        patternBurstEnd(b, "Trading is locked - skipped the rest of the burst.", "error-msg");
        return false;
    }
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) {
        patternBurstEnd(b, "Stream disconnected - burst cancelled.", "error-msg");
        return false;
    }
    stake = Math.round(stake * 100) / 100;
    s.step += 1;
    s.stake = stake;
    const duration = parseInt(b.durationInput.value, 10) || 1;
    const token = `${b.prefix}${Date.now()}_${s.step}`;
    s.token = token;
    s.contractId = null;
    s.checked = s.step === 1; // from trade 2 on, verify the entry tick
    if (differsDigit === undefined || differsDigit === null) s.touchDigit = null;
    challengeBatchExpectedCounts[token] = 1;
    // Trade 1 = the pattern's Over/Under. Trade 2 = Differs on that same barrier digit.
    const contractType = s.step === 1 ? s.match.contract_type : "DIGITDIFF";
    const barrier = (s.step > 1 && differsDigit !== undefined && differsDigit !== null) ? String(differsDigit) : s.match.barrier;
    const tradeLabel = s.step === 1 ? s.match.label : `Differs ${barrier} (run ${s.step - 1}/${s.total - 1})`;

    optionsWebSocket.send(JSON.stringify({
        "buy": 1,
        "price": stake,
        "subscribe": 1,
        "parameters": {
            "amount": stake,
            "basis": "stake",
            "contract_type": contractType,
            "currency": currencyText.textContent || "USD",
            "duration": duration,
            "duration_unit": "t",
            "underlying_symbol": marketDropdown.value,
            "barrier": barrier
        },
        "passthrough": { "bulkRunId": token }
    }));
    b.addTotal(1);

    // Safety net: if a settlement never arrives, don't stay frozen forever.
    patternArmWatchdog(b, duration * 3000 + 20000,
        () => !!b.state,
        () => b.state && b.state.contractId,
        () => patternBurstEnd(b, "A trade did not report back in time - releasing the burst.", "error-msg"));

    logToConsole(`[${b.tag}] Burst trade ${s.step}/${s.total} fired: ${tradeLabel}, stake $${stake.toFixed(2)}. (${b.getTotal()} / ${b.maxInput.value} trades this run)`, "success-msg");
    return true;
}

function patternBurstOnSettled(b, contract) {
    const s = b.state;
    if (!s) {
        if (b.rec && b.rec.inFlight) { patternRecoveryOnSettled(b, contract); return; }
        b.setCooldown(false);
        return;
    }
    clearTimeout(b.watchdog);
    const profit = parseFloat(contract.profit);
    const p = Number.isFinite(profit) ? profit : 0;
    s.net += p;
    s.exitTime = Number(contract.exit_tick_time) || Number(contract.current_spot_time) || null;

    // A loss ends the burst: more Differs would not win it back, so hand over to the even/odd recovery.
    if (p < 0 && patternRecoveryConfig(b).on) {
        patternRecoveryStart(b, s, p);
        return;
    }

    if (s.step >= s.total) {
        patternBurstEnd(b, `Burst done: net ${s.net >= 0 ? '+' : ''}${s.net.toFixed(2)}. Waiting for the next pattern.`, s.net >= 0 ? "success-msg" : "error-msg");
        return;
    }
    if (!b.isAuto()) {
        patternBurstEnd(b, "Auto-mode was stopped - not firing the rest of the burst.");
        return;
    }
    if (b.getTotal() + 1 > (parseInt(b.maxInput.value, 10) || 10)) {
        patternBurstEnd(b, "Max trade cap reached - not firing the rest of the burst.");
        return;
    }
    // Compound: previous stake + that trade's profit/loss, floored at the base stake.
    const next = Math.max(s.base, Math.round((s.stake + p) * 100) / 100);
    const wantDigit = patternBurstDiffersDigit(b);
    if (wantDigit !== null) {
        // Manual Differs digit: hold the next trade until that digit is touched, then buy on the very next tick.
        s.waiting = { digit: wantDigit, stake: next, ticks: 0 };
        patternArmWatchdog(b, 5 * 60 * 1000, () => !!(b.state && b.state.waiting), () => null,
            () => patternBurstEnd(b, `Digit ${wantDigit} was not touched in time - burst cancelled, waiting for the next pattern.`, "error-msg"));
        logToConsole(`[${b.tag}] Trade ${s.step} ${contract.status === 'won' ? 'won' : 'lost'} ${p >= 0 ? '+' : ''}${p.toFixed(2)} - waiting for digit ${wantDigit} to be touched, then Differs ${wantDigit} at $${next.toFixed(2)} on the next tick.`, p >= 0 ? "success-msg" : "error-msg");
        return;
    }
    logToConsole(`[${b.tag}] Trade ${s.step} ${contract.status === 'won' ? 'won' : 'lost'} ${p >= 0 ? '+' : ''}${p.toFixed(2)} - firing trade ${s.step + 1} now (Differs ${s.match.barrier}) at $${next.toFixed(2)}.`, p >= 0 ? "success-msg" : "error-msg");
    patternBurstFire(b, next);
}

// Called from the buy receipt: remembers which contract belongs to the burst trade in flight.
function patternBurstOnReceipt(b, contractId, token) {
    if (b.state && b.state.token === token) b.state.contractId = contractId;
    else if (b.rec && b.rec.token === token) b.rec.contractId = contractId;
}

// Verifies the "exact next tick" promise: counts ticks between the previous trade's exit tick and this
// trade's entry tick. 0 skipped = it entered on the very next tick.
function patternBurstCheckEntry(b, c) {
    const s = b.state;
    if (!s || s.checked || !s.exitTime || s.contractId !== c.contract_id) return;
    const entry = Number(c.entry_tick_time);
    if (!(entry > 0)) return;
    s.checked = true;
    const skipped = brfCdEpochs.filter(e => e > s.exitTime && e < entry).length;
    const from = (s.touchDigit !== undefined && s.touchDigit !== null) ? `digit ${s.touchDigit} was touched` : "the previous trade";
    if (entry <= s.exitTime) logToConsole(`[${b.tag}] Trade ${s.step} entered on the same tick that ${from === "the previous trade" ? "the previous trade exited" : from}.`, "success-msg");
    else if (skipped === 0) logToConsole(`[${b.tag}] Trade ${s.step} entered on the VERY NEXT tick after ${from}.`, "success-msg");
    else logToConsole(`[${b.tag}] Trade ${s.step} entered ${skipped} tick(s) late (the buy reached the server after the next tick had already printed).`, "error-msg");
}

// Runs straight from the websocket handler, ahead of the normal contract-update queue, so the next
// burst trade leaves the instant a burst trade settles instead of waiting behind ledger/log work.
function patternBurstEarlyUpdate(c) {
    if (!c || !c.contract_id) return;
    const pairs = [[patternOuActiveContractIds, PATTERN_BURST_POU], [patternO1U8ActiveContractIds, PATTERN_BURST_PO18]];
    for (const [ids, b] of pairs) {
        if (!ids.has(c.contract_id)) continue;
        patternBurstCheckEntry(b, c);
        if (c.status === "won" || c.status === "lost") {
            ids.delete(c.contract_id);
            patternBurstOnSettled(b, c);
        }
        return;
    }
}

function patternBurstOnError(b, message) {
    if (!b.state) {
        if (b.rec && b.rec.inFlight) {
            patternRecoveryEnd(b, `A recovery trade failed to open (${message}) - recovery cancelled, back to normal.`, "error-msg");
            return;
        }
        b.setCooldown(false);
        return;
    }
    patternBurstEnd(b, `A burst trade failed to open (${message}) - burst cancelled, waiting for the next pattern.`, "error-msg");
}

// --- EVEN/ODD MARTINGALE RECOVERY (after a lost burst trade) ---
// A lost trade ends the burst. The tab then waits for a "strike" - N digits in a row of the same
// parity (e.g. 3 evens) - and trades the OPPOSITE (3 evens -> Odd, 3 odds -> Even) with a martingale
// stake (previous stake x multiplier). A win ends the recovery. At most 2 recovery trades are made;
// after that (win or not) the tab goes back to its normal pattern watching.
const PATTERN_RECOVERY_RUNS = 2;

function patternRecoveryConfig(b) {
    const el = (k) => document.getElementById(b.recIds[k]);
    const on = !el('on') || el('on').value !== 'off';
    const strike = Math.min(8, Math.max(2, parseInt(el('strike') && el('strike').value, 10) || 3));
    const mult = Math.min(5, Math.max(1.1, parseFloat(el('mult') && el('mult').value) || 2.1));
    const cap = parseFloat(el('cap') && el('cap').value);
    return { on, strike, mult, cap: cap > 0 ? cap : Infinity };
}

function patternRecoveryLockInputs(b, locked) {
    Object.values(b.recIds).forEach(id => {
        const el = document.getElementById(id);
        if (el) el.disabled = locked;
    });
}

function patternRecoveryStart(b, s, lossProfit) {
    const cfg = patternRecoveryConfig(b);
    clearTimeout(b.watchdog);
    b.watchdog = null;
    b.state = null; // burst is over; the cooldown stays on so no new pattern starts during recovery
    b.setCooldown(true);
    b.rec = {
        strike: cfg.strike, mult: cfg.mult, cap: cfg.cap, base: s.base,
        deficit: Math.max(0, -s.net), net: 0, run: 0, inFlight: false,
        nextStake: Math.max(s.base, Math.round(s.stake * cfg.mult * 100) / 100),
        kind: null, count: 0, token: null
    };
    logToConsole(`[${b.tag}] Trade ${s.step} lost ${lossProfit.toFixed(2)} (burst net ${s.net.toFixed(2)}) - burst stopped. Recovery: waiting for ${cfg.strike} even or ${cfg.strike} odd digits in a row, then trading the opposite (up to ${PATTERN_RECOVERY_RUNS} runs, stake x${cfg.mult}).`, "warning-msg");
}

function patternRecoveryEnd(b, message, cls) {
    clearTimeout(b.watchdog);
    b.watchdog = null;
    b.rec = null;
    b.state = null;
    b.setCooldown(false);
    if (message) logToConsole(`[${b.tag}] ${message}`, cls || "system-msg");
}

// Called on every tick (hot path): tracks the parity streak and fires the opposite bet on a strike.
function patternRecoveryOnTick(digit) {
    const kind = digit % 2 === 0 ? 'even' : 'odd';
    for (const b of [PATTERN_BURST_POU, PATTERN_BURST_PO18]) {
        const r = b.rec;
        if (!r) continue;
        if (r.kind === kind) r.count += 1; else { r.kind = kind; r.count = 1; }
        if (r.inFlight) continue;
        if (!b.isAuto()) { patternRecoveryEnd(b, "Auto-mode was stopped - recovery cancelled."); continue; }
        if (r.count >= r.strike) patternRecoveryFire(b, r, kind);
    }
}

function patternRecoveryFire(b, r, streakKind) {
    if (isTradingLocked()) {
        patternRecoveryEnd(b, "Trading is locked - recovery cancelled, back to normal.", "error-msg");
        return;
    }
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) {
        patternRecoveryEnd(b, "Stream disconnected - recovery cancelled.", "error-msg");
        return;
    }
    if (b.getTotal() + 1 > (parseInt(b.maxInput.value, 10) || 10)) {
        patternRecoveryEnd(b, "Max trade cap reached - recovery cancelled, back to normal.");
        return;
    }
    let stake = Math.round(r.nextStake * 100) / 100;
    if (stake > r.cap) {
        stake = r.cap;
        logToConsole(`[${b.tag}] Recovery stake limited to the max of $${r.cap.toFixed(2)}.`, "warning-msg");
    }
    const contractType = streakKind === 'even' ? 'DIGITODD' : 'DIGITEVEN';
    const duration = parseInt(b.durationInput.value, 10) || 1;
    r.run += 1;
    r.stake = stake;
    r.inFlight = true;
    r.count = 0;
    r.kind = null;
    r.token = `${b.prefix}${Date.now()}_R${r.run}`;
    challengeBatchExpectedCounts[r.token] = 1;

    optionsWebSocket.send(JSON.stringify({
        "buy": 1,
        "price": stake,
        "subscribe": 1,
        "parameters": {
            "amount": stake,
            "basis": "stake",
            "contract_type": contractType,
            "currency": currencyText.textContent || "USD",
            "duration": duration,
            "duration_unit": "t",
            "underlying_symbol": marketDropdown.value
        },
        "passthrough": { "bulkRunId": r.token }
    }));
    b.addTotal(1);

    patternArmWatchdog(b, duration * 3000 + 20000,
        () => !!b.rec,
        () => b.rec && b.rec.contractId,
        () => patternRecoveryEnd(b, "A recovery trade did not report back in time - back to normal.", "error-msg"));

    logToConsole(`[${b.tag}] Strike: ${r.strike}+ ${streakKind} digits in a row -> Recovery ${r.run}/${PATTERN_RECOVERY_RUNS}: ${contractType === 'DIGITODD' ? 'ODD' : 'EVEN'}, stake $${stake.toFixed(2)}. (${b.getTotal()} / ${b.maxInput.value} trades this run)`, "success-msg");
}

function patternRecoveryOnSettled(b, contract) {
    const r = b.rec;
    if (!r) { b.setCooldown(false); return; }
    clearTimeout(b.watchdog);
    const profit = parseFloat(contract.profit);
    const p = Number.isFinite(profit) ? profit : 0;
    r.net += p;
    r.inFlight = false;
    const won = p > 0 || contract.status === 'won';
    const left = r.net - r.deficit;
    if (won) {
        patternRecoveryEnd(b, `Recovery ${r.run} WON ${p >= 0 ? '+' : ''}${p.toFixed(2)} - ${left >= 0 ? `loss recovered (+${left.toFixed(2)} net)` : `loss partly recovered (${left.toFixed(2)} still down)`}. Back to normal pattern watching.`, "success-msg");
        return;
    }
    if (r.run >= PATTERN_RECOVERY_RUNS) {
        patternRecoveryEnd(b, `Recovery ${r.run} lost ${p.toFixed(2)} - both recovery runs used (${left.toFixed(2)} vs before the burst). Back to normal pattern watching.`, "error-msg");
        return;
    }
    if (!b.isAuto()) { patternRecoveryEnd(b, "Auto-mode was stopped - recovery cancelled."); return; }
    r.nextStake = Math.max(r.base, Math.round(r.stake * r.mult * 100) / 100);
    r.kind = null;
    r.count = 0;
    logToConsole(`[${b.tag}] Recovery ${r.run} lost ${p.toFixed(2)} - waiting for the next ${r.strike}-digit strike, next stake $${r.nextStake.toFixed(2)}.`, "warning-msg");
}

// --- RISE/FALL SIGNAL ---
// Real OHLC candle chart (via ticks_history style=candles, live-updated via ohlc messages) plus
// a fast/slow SMA crossover filtered by RSI, computed on whichever timeframe is selected.
// CALL = Rise, PUT = Fall (per Deriv's own trade-rise-fall reference implementation and
// community API docs; note that developers.deriv.com/docs/risefall currently lists these two
// swapped, which looks like a documentation typo, so this has been double-checked against
// Deriv's own example code).
const rfChartCanvas = document.getElementById('rf-chart-canvas');
const rfChartCtx = rfChartCanvas ? rfChartCanvas.getContext('2d') : null;
const rfSignalBadge = document.getElementById('rf-signal-badge');
const rfLastPriceDisplay = document.getElementById('rf-last-price');
const rfSmaFastDisplay = document.getElementById('rf-sma-fast');
const rfSmaSlowDisplay = document.getElementById('rf-sma-slow');
const rfRsiDisplay = document.getElementById('rf-rsi');
const rfChartIntervalSelect = document.getElementById('rf-chart-interval');
const rfSuggestionBanner = document.getElementById('rf-suggestion-banner');
const rfSuggestionText = document.getElementById('rf-suggestion-text');
const rfDurationLabel = document.getElementById('rf-duration-label');
const tradeDurationUnitRF = document.getElementById('trade-duration-unit-rf');
const tradeStakeRF = document.getElementById('trade-stake-rf');
const tradeDurationRF = document.getElementById('trade-duration-rf');
const maxTradesRFInput = document.getElementById('max-trades-rf');
const btnBuyRiseRF = document.getElementById('btn-buy-rise-rf');
const btnBuyFallRF = document.getElementById('btn-buy-fall-rf');
const btnToggleAutoRF = document.getElementById('btn-toggle-auto-rf');
const autoFollowSignalRF = document.getElementById('auto-follow-signal-rf');

let rfCurrentSignal = 'NEUTRAL';
let rfCandles = []; // {open, high, low, close, epoch}, ascending by time, only used in candle modes

// ===== PRICE-ACTION ENGINE =====
// The signal is no longer an SMA crossover. It reads the chart: swing structure (HH/HL vs LH/LL),
// support/resistance clustered from swing pivots, candlestick patterns on closed candles, the
// candle that is forming right now (how far from its open, how many ticks in, odds it closes up),
// and tick momentum. Each factor adds or subtracts points; the signal only fires when the
// points agree strongly enough (your "Min confluence" bar). Mixed readings = NEUTRAL (stand aside).
// A live scorecard grades every signal against what price actually did, so the engine is measured, not trusted.
const RF_ANALYSIS_TICKS = 600;
const RF_MIN_CLOSED_CANDLES = 12;
let rfTicks = [];                 // {p, t}: every tick since this market/timeframe was picked
let rfTickSeq = 0;
let rfAnalysis = { ready: false };
let rfPending = null;             // signal currently being graded by the scorecard
let rfScore = { w: 0, l: 0, recent: [] };
let rfPrevSignal = 'NEUTRAL';

const rfEl = (id) => document.getElementById(id);
const rfMinConfInput = rfEl('rf-min-conf');
const rfClamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function rfFmt(v) {
    const d = (marketDropdown && learnedDecimals[marketDropdown.value]) || 2;
    return Number(v).toFixed(d);
}

// --- indicator math ---
function sma(values, period) {
    if (values.length < period) return null;
    const slice = values.slice(values.length - period);
    return slice.reduce((a, b) => a + b, 0) / period;
}

function rsi(values, period) {
    if (values.length < period + 1) return null;
    const slice = values.slice(values.length - period - 1);
    let gains = 0, losses = 0;
    for (let i = 1; i < slice.length; i++) {
        const delta = slice[i] - slice[i - 1];
        if (delta >= 0) gains += delta; else losses -= delta;
    }
    if (gains === 0 && losses === 0) return 50;
    if (losses === 0) return 100;
    const rs = (gains / period) / (losses / period);
    return 100 - (100 / (1 + rs));
}

function rfEma(values, period) {
    if (values.length < period) return null;
    const k = 2 / (period + 1);
    let e = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
    for (let i = period; i < values.length; i++) e = values[i] * k + e * (1 - k);
    return e;
}

function rfAtr(candles, period) {
    if (candles.length < 2) return 0;
    const n = Math.min(period, candles.length - 1);
    let sum = 0;
    for (let i = candles.length - n; i < candles.length; i++) {
        const c = candles[i], pc = candles[i - 1].close;
        sum += Math.max(c.high - c.low, Math.abs(c.high - pc), Math.abs(c.low - pc));
    }
    return sum / n;
}

function rfNormCdf(x) {
    const t = 1 / (1 + 0.2316419 * Math.abs(x));
    const d = 0.3989423 * Math.exp(-x * x / 2);
    const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return x > 0 ? 1 - p : p;
}

// --- swing pivots: a high/low that beats `k` neighbours on each side ---
function rfFindPivots(candles, k) {
    const piv = [];
    for (let i = k; i < candles.length - k; i++) {
        let isH = true, isL = true;
        for (let j = 1; j <= k; j++) {
            if (!(candles[i].high > candles[i - j].high && candles[i].high >= candles[i + j].high)) isH = false;
            if (!(candles[i].low < candles[i - j].low && candles[i].low <= candles[i + j].low)) isL = false;
        }
        if (isH) piv.push({ i, price: candles[i].high, type: 'H' });
        if (isL) piv.push({ i, price: candles[i].low, type: 'L' });
    }
    return piv;
}

// --- support/resistance: swing prices that keep landing in the same zone become one level ---
function rfClusterLevels(pivots, tol) {
    const levels = [];
    pivots.slice().sort((a, b) => a.price - b.price).forEach(p => {
        const last = levels[levels.length - 1];
        if (last && p.price - last.max <= tol) { last.sum += p.price; last.n++; last.max = p.price; }
        else levels.push({ sum: p.price, n: 1, max: p.price });
    });
    return levels.map(l => ({ price: l.sum / l.n, touches: l.n }));
}

function rfPickLevel(levels, price, above, atrVal) {
    const cand = levels.filter(l => above ? l.price > price : l.price < price);
    if (!cand.length) return null;
    cand.sort((a, b) => Math.abs(a.price - price) - Math.abs(b.price - price));
    const l = cand[0];
    return { price: l.price, touches: l.touches, distAtr: Math.abs(l.price - price) / atrVal };
}

// --- market structure: are swing highs/lows stepping up, stepping down, or going nowhere? ---
function rfStructure(pivots, atrVal, closed) {
    const hs = pivots.filter(p => p.type === 'H'), ls = pivots.filter(p => p.type === 'L');
    if (hs.length < 2 || ls.length < 2) return { state: 'UNKNOWN', label: 'Not enough swings yet', bos: 0 };
    const tol = atrVal * 0.1;
    const sign = (a, b) => a > b + tol ? 1 : a < b - tol ? -1 : 0;
    const hS = sign(hs[hs.length - 1].price, hs[hs.length - 2].price);
    const lS = sign(ls[ls.length - 1].price, ls[ls.length - 2].price);
    let state = 'RANGE', label = 'Sideways \u2014 swings are mixed';
    if (hS >= 0 && lS >= 0 && hS + lS > 0) {
        state = 'BULL';
        label = (hS > 0 && lS > 0) ? 'Bullish \u2014 higher highs & higher lows' : 'Bullish \u2014 swings stepping up';
    } else if (hS <= 0 && lS <= 0 && hS + lS < 0) {
        state = 'BEAR';
        label = (hS < 0 && lS < 0) ? 'Bearish \u2014 lower highs & lower lows' : 'Bearish \u2014 swings stepping down';
    }
    const lastClose = closed[closed.length - 1].close;
    let bos = 0;
    if (lastClose > hs[hs.length - 1].price) bos = 1;
    else if (lastClose < ls[ls.length - 1].price) bos = -1;
    return { state, label, bos };
}

// --- candlestick pattern on the last CLOSED candle ---
function rfPattern(closed, atrVal) {
    if (closed.length < 2) return null;
    const c = closed[closed.length - 1], p = closed[closed.length - 2];
    const body = Math.abs(c.close - c.open), range = c.high - c.low;
    if (range <= 0) return null;
    const upper = c.high - Math.max(c.open, c.close), lower = Math.min(c.open, c.close) - c.low;
    const cUp = c.close > c.open, pUp = p.close > p.open, pBody = Math.abs(p.close - p.open);
    if (cUp && !pUp && pBody > 0 && c.close >= p.open && c.open <= p.close && body > pBody)
        return { name: 'Bullish engulfing', dir: 1, strength: 1 };
    if (!cUp && pUp && pBody > 0 && c.close <= p.open && c.open >= p.close && body > pBody)
        return { name: 'Bearish engulfing', dir: -1, strength: 1 };
    if (body / range <= 0.35 && lower >= 2 * Math.max(body, range * 0.05) && upper <= range * 0.2)
        return { name: 'Hammer (lows rejected)', dir: 1, strength: 0.8 };
    if (body / range <= 0.35 && upper >= 2 * Math.max(body, range * 0.05) && lower <= range * 0.2)
        return { name: 'Shooting star (highs rejected)', dir: -1, strength: 0.8 };
    if (body / range <= 0.1) return { name: 'Doji (indecision)', dir: 0, strength: 0 };
    if (body / range >= 0.8 && body >= 0.8 * atrVal)
        return { name: cUp ? 'Strong bullish candle' : 'Strong bearish candle', dir: cUp ? 1 : -1, strength: 0.7 };
    return { name: cUp ? 'Plain bullish candle' : 'Plain bearish candle', dir: 0, strength: 0 };
}

// --- tick-level reads ---
function rfTickMomentum() {
    let streak = 0, dir = 0;
    for (let i = rfTicks.length - 1; i > 0; i--) {
        const d = rfTicks[i].p - rfTicks[i - 1].p;
        const s = d > 0 ? 1 : d < 0 ? -1 : 0;
        if (s === 0) break;
        if (dir === 0) dir = s;
        if (s !== dir) break;
        streak++;
    }
    return { streak, dir };
}

function rfAvgSwingTicks() {
    const pseudo = rfTicks.slice(-200).map(t => ({ high: t.p, low: t.p }));
    const idx = rfFindPivots(pseudo, 2).map(p => p.i).sort((x, y) => x - y);
    if (idx.length < 3) return 6;
    return (idx[idx.length - 1] - idx[0]) / (idx.length - 1);
}

function rfAvgRun(closed) {
    const runs = [];
    let cur = 0, dir = 0;
    closed.forEach(c => {
        const d = c.close >= c.open ? 1 : -1;
        if (d === dir) cur++; else { if (cur) runs.push(cur); cur = 1; dir = d; }
    });
    if (cur) runs.push(cur);
    return runs.length ? runs.reduce((a, b) => a + b, 0) / runs.length : 1;
}

// --- the candle that is forming right now ---
// pUp is the exact random-walk answer to "given how far it has moved and how much time is left,
// how likely is it to close above its open?" - it rises toward 100% as the candle matures.
function rfForming(forming, atrVal, granSec) {
    const nowT = rfTicks[rfTicks.length - 1].t;
    const elapsed = rfClamp(nowT - forming.epoch, 0, granSec);
    const recent = rfTicks.slice(-61);
    let sq = 0;
    for (let i = 1; i < recent.length; i++) sq += Math.pow(recent[i].p - recent[i - 1].p, 2);
    const sigma = recent.length > 1 ? Math.sqrt(sq / (recent.length - 1)) : 0;
    const interval = recent.length > 1 ? (recent[recent.length - 1].t - recent[0].t) / (recent.length - 1) : 2;
    const remainingTicks = interval > 0 ? (granSec - elapsed) / interval : 0;
    const disp = forming.close - forming.open;
    let pUp;
    if (remainingTicks < 0.5 || sigma <= 0) pUp = disp > 0 ? 1 : disp < 0 ? 0 : 0.5;
    else pUp = rfNormCdf(disp / (sigma * Math.sqrt(remainingTicks)));
    const ticks = rfTicks.filter(t => t.t >= forming.epoch).length;
    return { open: forming.open, disp, dispAtr: disp / atrVal, elapsed, elapsedFrac: elapsed / granSec, ticks, pUp };
}

function rfGranularity() {
    const m = currentRfMode();
    return m === 'ticks' ? 60 : parseInt(m, 10);
}

// How long to hold: tick view = about one typical tick swing; candle view = the typical run of same-coloured candles.
function rfHold(closed, mode) {
    if (mode === 'ticks') {
        const n = rfClamp(Math.round(rfAvgSwingTicks()), 5, 10);
        return { value: n, unit: 't', text: `${n} ticks (about one typical swing)` };
    }
    const gm = Math.max(1, Math.round(parseInt(mode, 10) / 60));
    const run = rfClamp(Math.round(rfAvgRun(closed.slice(-30))), 1, 5);
    const mins = Math.min(60, run * gm);
    return { value: mins, unit: 'm', text: `${mins} minute${mins === 1 ? '' : 's'} (about ${run} candle${run === 1 ? '' : 's'})` };
}

function rfAnalyze() {
    const mode = currentRfMode();
    const granSec = rfGranularity();
    const closed = rfCandles.slice(0, -1);
    if (closed.length < RF_MIN_CLOSED_CANDLES || rfTicks.length < 8) return { ready: false, have: closed.length };

    const formingCandle = rfCandles[rfCandles.length - 1];
    const price = rfTicks[rfTicks.length - 1].p;
    const atrVal = Math.max(rfAtr(closed, 14), price * 1e-7);

    const piv = rfFindPivots(closed, 2);
    const struct = rfStructure(piv, atrVal, closed);
    const levels = rfClusterLevels(piv, atrVal * 0.25);
    const res = rfPickLevel(levels, price, true, atrVal);
    const sup = rfPickLevel(levels, price, false, atrVal);
    const closes = closed.map(c => c.close).concat(price);
    const e9 = rfEma(closes, 9), e21 = rfEma(closes, 21);
    const pat = rfPattern(closed, atrVal);
    const fc = rfForming(formingCandle, atrVal, granSec);
    const mom = rfTickMomentum();

    let score = 0;
    const reasons = [];
    const add = (pts, text) => { if (pts) { score += pts; reasons.push({ pts, text }); } };

    if (struct.state === 'BULL') add(25, 'Structure is bullish (swings stepping up)');
    else if (struct.state === 'BEAR') add(-25, 'Structure is bearish (swings stepping down)');
    if (struct.bos === 1) add(8, 'Last close broke above the latest swing high');
    if (struct.bos === -1) add(-8, 'Last close broke below the latest swing low');
    if (e9 !== null && e21 !== null) {
        if (e9 > e21 && price > e21) add(12, 'Price above a rising EMA 9/21');
        else if (e9 < e21 && price < e21) add(-12, 'Price below a falling EMA 9/21');
    }
    if (sup && sup.distAtr <= 0.6) add(10, `Sitting on support ${rfFmt(sup.price)}`);
    if (res && res.distAtr <= 0.6) add(-10, `Pressing into resistance ${rfFmt(res.price)}`);
    if (pat && pat.dir) {
        const atLevel = (pat.dir > 0 && sup && sup.distAtr <= 0.8) || (pat.dir < 0 && res && res.distAtr <= 0.8);
        add(pat.dir * Math.round(10 * pat.strength * (atLevel ? 1.5 : 1)), pat.name + (atLevel ? ' at a key level' : ''));
    }
    const fcPts = rfClamp(Math.round(fc.dispAtr * 10 * (0.5 + 0.5 * fc.elapsedFrac)), -10, 10);
    if (Math.abs(fcPts) >= 2) add(fcPts, `Forming candle is ${fcPts > 0 ? 'up' : 'down'} ${Math.abs(fc.dispAtr).toFixed(2)} ATR from its open`);
    if (mom.streak >= 2) add(mom.dir * Math.min(8, 2 + mom.streak * 2), `${mom.streak} ${mom.dir > 0 ? 'up' : 'down'}-ticks in a row`);

    // room to run: a trade into a wall that is close is a worse trade
    if (score > 0 && res && res.distAtr > 0.6 && res.distAtr < 1.2) add(-6, 'Resistance is close overhead \u2014 little room to run');
    if (score < 0 && sup && sup.distAtr > 0.6 && sup.distAtr < 1.2) add(6, 'Support is close below \u2014 little room to fall');

    const minConf = rfClamp(parseFloat(rfMinConfInput && rfMinConfInput.value) || 50, 10, 95);
    const conf = Math.min(100, Math.round(Math.abs(score) / 70 * 100));
    let signal = 'NEUTRAL';
    let note = `No clear edge \u2014 stand aside (confluence ${conf}% is under your ${minConf}% bar)`;
    if (conf >= minConf) {
        signal = score > 0 ? 'RISE' : 'FALL';
        note = '';
        if (mom.streak >= 3 && mom.dir === -Math.sign(score)) {
            signal = 'NEUTRAL';
            note = 'Waiting \u2014 ticks are running hard against the setup';
        }
    }
    return {
        ready: true, signal, note, score, conf, minConf, reasons, struct, res, sup, pat, fc, mom, levels, piv,
        price, atr: atrVal, granSec, hold: rfHold(closed, mode)
    };
}

// --- scorecard: grade each fresh signal against what price really did over its suggested hold ---
function trackRfSignal(a) {
    if (!a.ready) return;
    if ((a.signal === 'RISE' || a.signal === 'FALL') && a.signal !== rfPrevSignal && !rfPending) {
        const last = rfTicks[rfTicks.length - 1];
        rfPending = { dir: a.signal, entry: last.p, t: last.t, seq: rfTickSeq, unit: a.hold.unit, n: a.hold.value };
        renderRfScorecard();
    }
    rfPrevSignal = a.signal;
}

function resolveRfPending() {
    if (!rfPending) return;
    const last = rfTicks[rfTicks.length - 1];
    const done = rfPending.unit === 't' ? (rfTickSeq - rfPending.seq >= rfPending.n) : (last.t - rfPending.t >= rfPending.n * 60);
    if (!done) return;
    const won = rfPending.dir === 'RISE' ? last.p > rfPending.entry : last.p < rfPending.entry; // a flat finish loses, like the real contract
    if (won) rfScore.w++; else rfScore.l++;
    rfScore.recent.unshift(won);
    if (rfScore.recent.length > 12) rfScore.recent.pop();
    rfPending = null;
    renderRfScorecard();
}

function renderRfScorecard() {
    const el = rfEl('rf-scorecard');
    if (!el) return;
    const n = rfScore.w + rfScore.l;
    let text = n
        ? `${rfScore.w} won / ${rfScore.l} lost (${Math.round(rfScore.w / n * 100)}% of ${n}) \u00b7 break-even is roughly 52% \u00b7 ${rfScore.recent.map(w => w ? '\u2713' : '\u2717').join(' ')}`
        : 'No signals graded yet';
    if (n > 0 && n < 30) text += ' \u00b7 too few to trust yet';
    if (rfPending) text += ` \u00b7 grading ${rfPending.dir} (${rfPending.n}${rfPending.unit === 't' ? ' ticks' : ' min'})`;
    el.textContent = text;
}

// --- UI: the "market read" panel ---
function renderRfMarketRead(a) {
    const set = (id, text, cls) => {
        const el = rfEl(id);
        if (!el) return;
        el.textContent = text;
        if (cls !== undefined) el.className = cls;
    };
    if (!a.ready) {
        ['rf-structure', 'rf-resistance', 'rf-support', 'rf-pattern', 'rf-forming', 'rf-close-proj', 'rf-tick-mom']
            .forEach(id => set(id, '--', 'system-msg'));
        set('rf-conf-text', 'Warming up\u2026', 'system-msg');
        const fill = rfEl('rf-conf-fill'); if (fill) fill.style.width = '0%';
        const ul = rfEl('rf-reasons'); if (ul) ul.innerHTML = '';
        return;
    }
    const S = a.struct;
    const arrow = S.state === 'BULL' ? '\u25B2 ' : S.state === 'BEAR' ? '\u25BC ' : '\u2194 ';
    const bos = S.bos > 0 ? ' \u00b7 last close is above the latest swing high' : S.bos < 0 ? ' \u00b7 last close is below the latest swing low' : '';
    set('rf-structure', arrow + S.label + bos, S.state === 'BULL' ? 'success-msg' : S.state === 'BEAR' ? 'error-msg' : 'system-msg');
    set('rf-resistance', a.res ? `${rfFmt(a.res.price)} \u00b7 ${a.res.distAtr.toFixed(1)} ATR above \u00b7 ${a.res.touches} touch${a.res.touches === 1 ? '' : 'es'}` : 'None overhead \u2014 price is at the top of the range', 'error-msg');
    set('rf-support', a.sup ? `${rfFmt(a.sup.price)} \u00b7 ${a.sup.distAtr.toFixed(1)} ATR below \u00b7 ${a.sup.touches} touch${a.sup.touches === 1 ? '' : 'es'}` : 'None below \u2014 price is at the bottom of the range', 'success-msg');
    set('rf-pattern', a.pat ? a.pat.name : '--', a.pat && a.pat.dir > 0 ? 'success-msg' : a.pat && a.pat.dir < 0 ? 'error-msg' : 'system-msg');

    const f = a.fc, candleLabel = `${Math.round(a.granSec / 60) || 1}m candle`;
    set('rf-forming', `${candleLabel} \u00b7 ${Math.round(f.elapsed)}s of ${a.granSec}s \u00b7 ${f.ticks} ticks in \u00b7 ${f.disp >= 0 ? '\u25B2' : '\u25BC'} ${Math.abs(f.dispAtr).toFixed(2)} ATR from open`, f.disp > 0 ? 'success-msg' : f.disp < 0 ? 'error-msg' : 'system-msg');
    const pctUp = Math.round(f.pUp * 100);
    set('rf-close-proj', f.pUp >= 0.5 ? `\u25B2 ${pctUp}% to close above its open` : `\u25BC ${100 - pctUp}% to close below its open`, f.pUp >= 0.5 ? 'success-msg' : 'error-msg');

    const m = a.mom;
    if (m.streak >= 2) {
        set('rf-tick-mom', `${m.dir > 0 ? '\u25B2' : '\u25BC'} ${m.streak} ${m.dir > 0 ? 'up' : 'down'}-ticks in a row \u2014 short-term lean ${m.dir > 0 ? 'UP' : 'DOWN'}`, m.dir > 0 ? 'success-msg' : 'error-msg');
    } else {
        set('rf-tick-mom', 'No 2-tick run yet \u2014 no short-term lean', 'system-msg');
    }

    const bull = a.score > 0;
    const side = a.score === 0 ? 'neutral' : bull ? 'bullish' : 'bearish';
    set('rf-conf-text', `${a.conf}% ${side} (${a.minConf}% needed to signal)`, a.score === 0 ? 'system-msg' : bull ? 'success-msg' : 'error-msg');
    const fill = rfEl('rf-conf-fill');
    if (fill) {
        fill.style.width = a.conf + '%';
        fill.style.background = bull ? 'var(--accent-green)' : 'var(--accent-red)';
    }
    const ul = rfEl('rf-reasons');
    if (ul) {
        ul.innerHTML = '';
        a.reasons.forEach(r => {
            const li = document.createElement('li');
            li.className = r.pts > 0 ? 'up' : 'down';
            li.textContent = `${r.pts > 0 ? '+' : ''}${r.pts}  ${r.text}`;
            ul.appendChild(li);
        });
    }
}

function currentRfMode() {
    return rfChartIntervalSelect ? rfChartIntervalSelect.value : 'ticks'; // 'ticks' or a granularity in seconds (string)
}

function currentRfPrices() {
    return currentRfMode() === 'ticks' ? rfPriceHistory : rfCandles.map(c => c.close);
}

// --- suggested trade: direction + how long to hold (ticks in the tick view, minutes in a candle view) ---
function updateRfSuggestion(a) {
    if (!rfSuggestionBanner || !rfSuggestionText) return;
    if (!a.ready) { rfSuggestionBanner.style.display = 'none'; return; }
    rfSuggestionBanner.style.display = 'flex';
    if (a.signal !== 'RISE' && a.signal !== 'FALL') {
        rfSuggestionText.textContent = a.note;
        rfSuggestionText.className = 'system-msg';
        return;
    }
    // Auto-fill the trade controls; the person can still override either field before buying.
    if (tradeDurationRF) tradeDurationRF.value = a.hold.value;
    if (tradeDurationUnitRF) tradeDurationUnitRF.value = a.hold.unit;
    applyRfDurationUnitUI(a.hold.unit);
    rfSuggestionText.textContent = `${a.signal === 'RISE' ? 'Buy Rise' : 'Buy Fall'} \u2014 hold ${a.hold.text}`;
    rfSuggestionText.className = a.signal === 'RISE' ? 'success-msg' : 'error-msg';
}

function applyRfDurationUnitUI(unit) {
    if (!tradeDurationRF || !rfDurationLabel) return;
    if (unit === 't') {
        rfDurationLabel.textContent = 'Duration (Ticks):';
        tradeDurationRF.min = 5; tradeDurationRF.max = 10;
        tradeDurationRF.title = "Rise/Fall (CALL/PUT) contracts require a minimum of 5 ticks";
    } else {
        rfDurationLabel.textContent = 'Duration (Minutes):';
        tradeDurationRF.min = 1; tradeDurationRF.max = 60;
        tradeDurationRF.title = "Rise/Fall (CALL/PUT) minute contracts require a minimum of 1 minute";
    }
}
if (tradeDurationUnitRF) {
    tradeDurationUnitRF.addEventListener('change', (e) => applyRfDurationUnitUI(e.target.value));
}

function refreshRfIndicatorsAndSignal() {
    const prices = currentRfPrices();
    const fast = sma(prices, RF_FAST_PERIOD), slow = sma(prices, RF_SLOW_PERIOD), rsiVal = rsi(prices, RF_RSI_PERIOD);
    const a = rfAnalyze();
    rfAnalysis = a;
    rfCurrentSignal = a.ready ? a.signal : 'WARMING_UP';

    const lastPrice = rfTicks.length ? rfTicks[rfTicks.length - 1].p : null;
    if (rfLastPriceDisplay) rfLastPriceDisplay.textContent = lastPrice !== null ? String(lastPrice) : '--';
    if (rfSmaFastDisplay) rfSmaFastDisplay.textContent = fast !== null ? fast.toFixed(4) : '--';
    if (rfSmaSlowDisplay) rfSmaSlowDisplay.textContent = slow !== null ? slow.toFixed(4) : '--';
    if (rfRsiDisplay) rfRsiDisplay.textContent = rsiVal !== null ? rsiVal.toFixed(1) : '--';

    if (rfSignalBadge) {
        if (!a.ready) {
            rfSignalBadge.textContent = `Warming up\u2026 (${a.have || 0}/${RF_MIN_CLOSED_CANDLES} candles)`;
            rfSignalBadge.className = 'system-msg';
        } else if (a.signal === 'RISE') {
            rfSignalBadge.textContent = `\u2197 RISE (${a.conf}%)`;
            rfSignalBadge.className = 'success-msg';
        } else if (a.signal === 'FALL') {
            rfSignalBadge.textContent = `\u2198 FALL (${a.conf}%)`;
            rfSignalBadge.className = 'error-msg';
        } else {
            rfSignalBadge.textContent = '\u2194 NO TRADE';
            rfSignalBadge.className = 'system-msg';
        }
    }

    renderRfMarketRead(a);
    updateRfSuggestion(a);
    trackRfSignal(a);
    drawRfChart();
}

// Called on every raw tick in every chart mode: the micro read (tick streaks, forming-candle tick count)
// and the scorecard both need every tick. Wrapped so an engine error can never break the digit strategies.
function updateRiseFallSignal(price, epoch) {
    if (!price || isNaN(price)) return;
    if (rfPriceHistory.length === 0) { // market or timeframe was just (re)selected
        rfTicks = []; rfPending = null; rfPrevSignal = 'NEUTRAL';
        rfScore = { w: 0, l: 0, recent: [] };
        renderRfScorecard();
    }
    const t = Number.isFinite(epoch) && epoch > 0 ? epoch : Math.floor(Date.now() / 1000);
    rfPriceHistory.push(price);
    if (rfPriceHistory.length > RF_MAX_POINTS) rfPriceHistory.shift();
    rfTicks.push({ p: price, t });
    if (rfTicks.length > RF_ANALYSIS_TICKS) rfTicks.shift();
    rfTickSeq++;
    try {
        resolveRfPending();
        refreshRfIndicatorsAndSignal();
    } catch (err) {
        console.error('[Rise/Fall engine]', err);
    }
}

// --- candle subscription: always on (1m candles while the tick view is selected) so structure and S/R are always known ---
function maybeSetupRfCandles(symbolCode) {
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) return;
    if (candleSubId) optionsWebSocket.send(JSON.stringify({ "forget": candleSubId }));
    else optionsWebSocket.send(JSON.stringify({ "forget_all": ["candles"] }));
    candleSubId = null;
    rfCandles = [];
    optionsWebSocket.send(JSON.stringify({
        "ticks_history": symbolCode,
        "end": "latest",
        "style": "candles",
        "granularity": rfGranularity(),
        "count": 60,
        "subscribe": 1
    }));
}

function handleRfCandleHistory(candles) {
    if (!Array.isArray(candles)) return;
    rfCandles = candles.map(c => ({
        open: parseFloat(c.open), high: parseFloat(c.high), low: parseFloat(c.low),
        close: parseFloat(c.close), epoch: Number(c.epoch)
    }));
    try { refreshRfIndicatorsAndSignal(); } catch (err) { console.error('[Rise/Fall engine]', err); }
}

function handleRfOhlcUpdate(ohlc) {
    if (!ohlc) return;
    if (ohlc.granularity !== undefined && Number(ohlc.granularity) !== rfGranularity()) return; // stale subscription
    const openTime = Number(ohlc.open_time ?? ohlc.epoch);
    const candle = {
        open: parseFloat(ohlc.open), high: parseFloat(ohlc.high), low: parseFloat(ohlc.low),
        close: parseFloat(ohlc.close), epoch: openTime
    };
    const last = rfCandles[rfCandles.length - 1];
    if (last && last.epoch === openTime) {
        rfCandles[rfCandles.length - 1] = candle;
    } else {
        rfCandles.push(candle);
        if (rfCandles.length > 60) rfCandles.shift();
    }
    try { refreshRfIndicatorsAndSignal(); } catch (err) { console.error('[Rise/Fall engine]', err); }
}

if (rfChartIntervalSelect) {
    rfChartIntervalSelect.addEventListener('change', () => {
        rfPriceHistory = [];
        maybeSetupRfCandles(marketDropdown.value);
        if (rfSignalBadge) { rfSignalBadge.textContent = "Warming up\u2026"; rfSignalBadge.className = "system-msg"; }
        if (rfSuggestionBanner) rfSuggestionBanner.style.display = 'none';
    });
}

// --- chart rendering: candles/ticks + support & resistance + swing points + the open of the forming candle ---
function drawRfChart() {
    if (!rfChartCtx || !rfChartCanvas) return;
    const a = rfAnalysis || { ready: false };
    const dpr = window.devicePixelRatio || 1;
    const cssWidth = rfChartCanvas.clientWidth || 300;
    const cssHeight = rfChartCanvas.clientHeight || 240;
    if (rfChartCanvas.width !== cssWidth * dpr || rfChartCanvas.height !== cssHeight * dpr) {
        rfChartCanvas.width = cssWidth * dpr;
        rfChartCanvas.height = cssHeight * dpr;
    }
    const ctx = rfChartCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    const pad = { top: 12, right: 66, bottom: 10, left: 8 };
    const w = cssWidth - pad.left - pad.right;
    const h = cssHeight - pad.top - pad.bottom;

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 3; g++) {
        const gy = pad.top + (h / 3) * g;
        ctx.beginPath(); ctx.moveTo(pad.left, gy); ctx.lineTo(pad.left + w, gy); ctx.stroke();
    }

    const css = getComputedStyle(document.documentElement);
    const greenColor = css.getPropertyValue('--accent-green').trim() || '#1fd8a4';
    const redColor = css.getPropertyValue('--accent-red').trim() || '#f2455f';

    const tickMode = currentRfMode() === 'ticks';
    const prices = rfPriceHistory;
    const candles = rfCandles;
    if (tickMode ? prices.length < 2 : candles.length < 2) return;

    let min = tickMode ? Math.min(...prices) : Math.min(...candles.map(c => c.low));
    let max = tickMode ? Math.max(...prices) : Math.max(...candles.map(c => c.high));
    if (a.ready) {
        [a.res, a.sup].forEach(l => { if (l && l.distAtr <= 1.5) { min = Math.min(min, l.price); max = Math.max(max, l.price); } });
        if (tickMode) { min = Math.min(min, a.fc.open); max = Math.max(max, a.fc.open); }
    }
    const margin = (max - min) * 0.04 || 1;
    min -= margin; max += margin;
    const range = max - min;
    const yFor = (v) => pad.top + h - ((v - min) / range) * h;

    const hline = (v, color, dash, label) => {
        if (v < min || v > max) return;
        const y = yFor(v);
        ctx.save();
        ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.setLineDash(dash);
        ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(pad.left + w, y); ctx.stroke();
        ctx.restore();
        if (label) {
            ctx.fillStyle = color; ctx.font = '10px "JetBrains Mono", monospace'; ctx.textAlign = 'left';
            ctx.fillText(label, pad.left + w + 4, y + 3);
        }
    };
    if (a.ready) {
        a.levels.filter(l => l.touches >= 2).forEach(l => hline(l.price, 'rgba(255,255,255,0.16)', [2, 4], null));
        if (a.res) hline(a.res.price, redColor, [6, 4], 'R ' + rfFmt(a.res.price));
        if (a.sup) hline(a.sup.price, greenColor, [6, 4], 'S ' + rfFmt(a.sup.price));
    }

    const plotSeries = (values, xFor, color, width) => {
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
        let started = false;
        values.forEach((v, i) => {
            if (v === null || v === undefined) return;
            const x = xFor(i), y = yFor(v);
            if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
        });
        ctx.stroke();
    };
    const smaSeries = (arr, p) => arr.map((_, i) => i + 1 >= p ? sma(arr.slice(0, i + 1), p) : null);

    if (tickMode) {
        const xFor = (i) => pad.left + (i / (prices.length - 1)) * w;
        const trendColor = prices[prices.length - 1] >= prices[0] ? greenColor : redColor;
        plotSeries(prices, xFor, trendColor, 2);
        if (prices.length >= RF_FAST_PERIOD) plotSeries(smaSeries(prices, RF_FAST_PERIOD), xFor, 'rgba(77, 141, 255, 0.85)', 1.5);
        if (prices.length >= RF_SLOW_PERIOD) plotSeries(smaSeries(prices, RF_SLOW_PERIOD), xFor, 'rgba(255, 255, 255, 0.55)', 1.5);
        if (a.ready) hline(a.fc.open, 'rgba(255, 200, 87, 0.85)', [2, 3], 'O ' + rfFmt(a.fc.open));
        ctx.fillStyle = trendColor;
        ctx.beginPath(); ctx.arc(xFor(prices.length - 1), yFor(prices[prices.length - 1]), 3, 0, Math.PI * 2); ctx.fill();
        return;
    }

    const closes = candles.map(c => c.close);
    const slotW = w / candles.length;
    const bodyW = Math.max(2, slotW * 0.6);
    const xCenter = (i) => pad.left + slotW * (i + 0.5);
    candles.forEach((c, i) => {
        const x = xCenter(i);
        const color = c.close >= c.open ? greenColor : redColor;
        ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, yFor(c.high)); ctx.lineTo(x, yFor(c.low)); ctx.stroke();
        const yOpen = yFor(c.open), yClose = yFor(c.close);
        ctx.fillRect(x - bodyW / 2, Math.min(yOpen, yClose), bodyW, Math.max(1, Math.abs(yClose - yOpen)));
    });
    if (closes.length >= RF_FAST_PERIOD) plotSeries(smaSeries(closes, RF_FAST_PERIOD), xCenter, 'rgba(77, 141, 255, 0.85)', 1.5);
    if (closes.length >= RF_SLOW_PERIOD) plotSeries(smaSeries(closes, RF_SLOW_PERIOD), xCenter, 'rgba(255, 255, 255, 0.55)', 1.5);
    if (a.ready) {
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        a.piv.forEach(p => {
            ctx.beginPath();
            ctx.arc(xCenter(p.i), yFor(p.price) + (p.type === 'H' ? -5 : 5), 2, 0, Math.PI * 2);
            ctx.fill();
        });
    }
}

// --- auto-mode + manual trade execution ---
function handleRiseFallAutoTick() {
    if (!isAutoTradingRF || rfCooldown) return;
    if (rfCurrentSignal !== 'RISE' && rfCurrentSignal !== 'FALL') return;

    const maxAllowed = parseInt(maxTradesRFInput.value, 10) || 10;
    if (totalTradesExecutedRF + 1 > maxAllowed) {
        logToConsole(`[Rise/Fall] Max trade cap reached (${totalTradesExecutedRF}/${maxAllowed}). Stopping auto-mode.`, "system-msg");
        toggleAutoRF(false);
        return;
    }

    executeRiseFall(rfCurrentSignal, true);
}

function executeRiseFall(direction, isAuto) {
    if (isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        return;
    }
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) {
        logToConsole("Error: Real-time stream must be connected before running trades.", "error-msg");
        return;
    }

    const symbol = marketDropdown.value;
    const stake = parseFloat(tradeStakeRF.value);
    const unit = tradeDurationUnitRF ? tradeDurationUnitRF.value : 't';
    const minDuration = unit === 't' ? 5 : 1;
    const duration = Math.max(minDuration, parseInt(tradeDurationRF.value, 10) || minDuration);
    const currency = currencyText.textContent || "USD";
    const contractType = direction === 'RISE' ? 'CALL' : 'PUT';
    const bulkRunToken = "RISEFALL_" + Date.now();
    challengeBatchExpectedCounts[bulkRunToken] = 1;

    optionsWebSocket.send(JSON.stringify({
        "buy": 1,
        "price": stake,
        "subscribe": 1,
        "parameters": {
            "amount": stake,
            "basis": "stake",
            "contract_type": contractType,
            "currency": currency,
            "duration": duration,
            "duration_unit": unit,
            "underlying_symbol": symbol
        },
        "passthrough": { "bulkRunId": bulkRunToken }
    }));

    const unitLabel = unit === 't' ? `${duration}t` : `${duration}m`;
    if (isAuto) {
        totalTradesExecutedRF += 1;
        rfCooldown = true;
        logToConsole(`[Rise/Fall Auto] Signal fired ${direction} \u2192 buying ${contractType} (${unitLabel}). Run: ${totalTradesExecutedRF} / ${maxTradesRFInput.value}.`, "success-msg");
    } else {
        logToConsole(`[Rise/Fall Manual] Buying ${contractType} ($${stake.toFixed(2)}, ${unitLabel}).`, "success-msg");
    }
}

if (btnBuyRiseRF) btnBuyRiseRF.addEventListener('click', () => executeRiseFall('RISE', false));
if (btnBuyFallRF) btnBuyFallRF.addEventListener('click', () => executeRiseFall('FALL', false));

if (btnToggleAutoRF) btnToggleAutoRF.addEventListener('click', () => toggleAutoRF(!isAutoTradingRF));
function toggleAutoRF(state) {
    if (!btnToggleAutoRF) return;
    if (state && isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        return;
    }
    if (state && autoFollowSignalRF && !autoFollowSignalRF.checked) {
        logToConsole("[Rise/Fall] Tick the \"Auto-trade automatically\" box first to enable Auto-Mode.", "error-msg");
        return;
    }
    isAutoTradingRF = state;
    btnToggleAutoRF.textContent = state ? "Stop Rise/Fall Auto-Mode" : "Start Rise/Fall Auto-Mode";
    btnToggleAutoRF.classList.toggle('stream-active', state);

    tradeStakeRF.disabled = state;
    tradeDurationRF.disabled = state;
    if (tradeDurationUnitRF) tradeDurationUnitRF.disabled = state;
    maxTradesRFInput.disabled = state;
    if (autoFollowSignalRF) autoFollowSignalRF.disabled = state;
    if (rfChartIntervalSelect) rfChartIntervalSelect.disabled = state;

    if (state) {
        rfCooldown = false;
        totalTradesExecutedRF = 0;
        logToConsole(`Rise/Fall Auto-Mode Started. Cap Target: ${maxTradesRFInput.value} trades. Trading on the next RISE/FALL signal, duration auto-set from the signal's suggestion...`, "success-msg");
    } else {
        logToConsole("Rise/Fall Auto-Mode Stopped.");
    }
}

window.addEventListener('resize', () => { if (currentRfPrices().length >= 2) drawRfChart(); });

// --- HL PRO: tick-direction confirmation followed by a Higher/Lower pair ---
const HL_PRO_XML_SYMBOL = '1HZ100V';
const hlProStakeInput = document.getElementById('hl-pro-stake');
const hlProDurationInput = document.getElementById('hl-pro-duration');
const hlProBarrierInput = document.getElementById('hl-pro-barrier');
const hlProConfirmationInput = document.getElementById('hl-pro-confirmation');
const btnToggleAutoHLPro = document.getElementById('btn-toggle-auto-hl-pro');
const hlProStatusEl = document.getElementById('hl-pro-status');
const hlProMarketEl = document.getElementById('hl-pro-market');
const hlProSignalEl = document.getElementById('hl-pro-signal');
const hlProStreakEl = document.getElementById('hl-pro-streak');
const hlProTicksEl = document.getElementById('hl-pro-ticks');
const hlProPairsEl = document.getElementById('hl-pro-pairs');
const hlProLegsEl = document.getElementById('hl-pro-legs');
const hlProNetEl = document.getElementById('hl-pro-net');
let hlProCycle = null;
let hlProWatchdog = null;
let hlProCheckingBarrier = false;
let hlProPreviousPrice = null;
let hlProCurrentPrice = null;
let hlProCurrentSymbol = null;
let hlProUpStreak = 0;
let hlProDownStreak = 0;
let hlProTicksAnalyzed = 0;
let hlProSignal = 'SCANNING';
let hlProTokenSequence = 0;
const hlProStats = { pairs: 0, won: 0, lost: 0, net: 0, pnlIncomplete: 0 };

function hlProConfig() {
    const stake = Number(hlProStakeInput.value);
    const duration = Number(hlProDurationInput.value);
    const barrier = Number(hlProBarrierInput.value);
    const confirmation = Number(hlProConfirmationInput.value);
    if (!Number.isFinite(stake) || stake <= 0) return { error: 'Enter a stake above 0.' };
    if (!Number.isInteger(duration) || duration < 1) return { error: 'Duration must be a positive whole number of ticks.' };
    if (!Number.isFinite(barrier) || barrier <= 0) return { error: 'Barrier offset must be greater than 0.' };
    if (!Number.isInteger(confirmation) || confirmation < 1 || confirmation > 100) return { error: 'Required direction ticks must be a whole number from 1 to 100.' };
    return { stake, duration, barrier, confirmation };
}

function hlProRender() {
    const online = !!(optionsWebSocket && optionsWebSocket.readyState === WebSocket.OPEN);
    if (hlProStatusEl) {
        hlProStatusEl.textContent = !online ? 'OFFLINE - connect the stream'
            : hlProCycle ? `PAIR SETTLING - ${hlProCycle.openIds.size} open contract(s)`
                : hlProCheckingBarrier ? `CHECKING BARRIER - ${marketDropdown.value || 'select a market'}`
                    : isAutoTradingHLPro ? `RUNNING - ${marketDropdown.value || 'select a market'}`
                        : `READY - ${marketDropdown.value || 'select a market'}`;
        hlProStatusEl.className = isAutoTradingHLPro ? 'success-msg' : 'system-msg';
        if (hlProCycle) hlProStatusEl.className = 'warning-msg';
    }
    if (hlProMarketEl) hlProMarketEl.textContent = marketDropdown.value || '--';
    if (hlProSignalEl) {
        hlProSignalEl.textContent = hlProSignal;
        hlProSignalEl.className = hlProSignal.includes('HIGHER') ? 'success-msg'
            : hlProSignal.includes('LOWER') || hlProSignal.includes('FALLING') ? 'error-msg'
                : 'system-msg';
    }
    if (hlProStreakEl) hlProStreakEl.textContent = `${hlProUpStreak} / ${hlProDownStreak}`;
    if (hlProTicksEl) hlProTicksEl.textContent = String(hlProTicksAnalyzed);
    if (hlProPairsEl) hlProPairsEl.textContent = String(hlProStats.pairs);
    if (hlProLegsEl) hlProLegsEl.textContent = `${hlProStats.won} / ${hlProStats.lost}`;
    if (hlProNetEl) {
        const sign = hlProStats.net >= 0 ? '+' : '';
        hlProNetEl.textContent = `${sign}${hlProStats.net.toFixed(2)} ${currencyText.textContent || 'USD'}${hlProStats.pnlIncomplete ? ' (incomplete)' : ''}`;
        hlProNetEl.className = hlProStats.pnlIncomplete ? 'warning-msg'
            : hlProStats.net > 0 ? 'success-msg' : hlProStats.net < 0 ? 'error-msg' : 'system-msg';
    }
}

function hlProResetSignal() {
    hlProPreviousPrice = null;
    hlProCurrentPrice = null;
    hlProUpStreak = 0;
    hlProDownStreak = 0;
    hlProTicksAnalyzed = 0;
    hlProSignal = 'SCANNING';
    hlProRender();
}

function hlProOnTick(price, symbol) {
    if (!Number.isFinite(price)) return;
    if (hlProCurrentSymbol && symbol && hlProCurrentSymbol !== symbol) {
        if (isAutoTradingHLPro) hlProToggleAuto(false, 'market changed.');
        hlProResetSignal();
    }
    if (symbol) hlProCurrentSymbol = symbol;
    hlProCurrentPrice = price;
    hlProTicksAnalyzed += 1;

    if (hlProPreviousPrice === null) {
        hlProPreviousPrice = price;
        hlProSignal = 'COLLECTING TICKS';
        hlProRender();
        return;
    }

    const previous = hlProPreviousPrice;
    hlProPreviousPrice = price;
    const config = hlProConfig();
    if (price > previous) {
        hlProUpStreak += 1;
        hlProDownStreak = 0;
        hlProSignal = hlProUpStreak >= config.confirmation ? 'HIGHER CONFIRMED' : 'RISING - CONFIRMING';
    } else if (price < previous) {
        hlProDownStreak += 1;
        hlProUpStreak = 0;
        hlProSignal = hlProDownStreak >= config.confirmation ? 'LOWER CONFIRMED' : 'FALLING - CONFIRMING';
    } else {
        hlProUpStreak = 0;
        hlProDownStreak = 0;
        hlProSignal = 'FLAT - WAIT';
    }

    hlProRender();
    if (isAutoTradingHLPro && !hlProCycle && !config.error
        && (hlProSignal === 'HIGHER CONFIRMED' || hlProSignal === 'LOWER CONFIRMED')) {
        hlProFirePair(hlProSignal === 'HIGHER CONFIRMED' ? 'RISING' : 'FALLING', config);
    }
}

async function hlProQuote(contractType, symbol, config) {
    for (let attempt = 0; attempt < 2; attempt++) {
        const symKey = hgProposalStyle === 0 ? 'underlying_symbol' : 'symbol';
        const response = await hgProposal({
            proposal: 1,
            amount: config.stake,
            basis: 'stake',
            contract_type: contractType,
            currency: currencyText.textContent || 'USD',
            duration: config.duration,
            duration_unit: 't',
            barrier: `+${config.barrier}`,
            [symKey]: symbol
        });
        if (response.proposal) return response;
        if (attempt === 0 && response.error && /symbol|underlying|additional|unrecogni|schema/i.test(response.error.message || '')) {
            hgProposalStyle = 1 - hgProposalStyle;
            continue;
        }
        return response;
    }
}

async function hlProFirePair(direction, config) {
    if (hlProCycle || hlProCheckingBarrier) return false;
    if (isTradingLocked()) {
        logToConsole(tradingLockMessage(), 'error-msg');
        hlProToggleAuto(false, 'trading is locked.');
        return false;
    }
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) {
        logToConsole('[HL Pro] Connect the live stream before starting.', 'error-msg');
        hlProToggleAuto(false, 'stream is disconnected.');
        return false;
    }
    const symbol = marketDropdown.value;
    if (!symbol) {
        logToConsole('[HL Pro] Select a market before starting.', 'error-msg');
        hlProToggleAuto(false, 'no market is selected.');
        return false;
    }
    if (symbol !== HL_PRO_XML_SYMBOL) {
        logToConsole(`[HL Pro] The supplied XML is configured for ${HL_PRO_XML_SYMBOL}. Select that market before trading.`, 'error-msg');
        hlProToggleAuto(false, 'the XML market is not selected.');
        return false;
    }
    if (!config || config.error) {
        logToConsole(`[HL Pro] ${config && config.error ? config.error : 'Settings are invalid.'}`, 'error-msg');
        hlProToggleAuto(false, 'settings are invalid.');
        return false;
    }

    const contractTypes = direction === 'RISING' ? ['CALLE', 'PUTE'] : ['PUTE', 'CALLE'];
    const contractLabels = contractTypes.map(type => type === 'CALLE' ? 'Higher' : 'Lower');
    hlProCheckingBarrier = true;
    hlProRender();
    let quotes;
    try {
        quotes = await Promise.all(contractTypes.map(type => hlProQuote(type, symbol, config)));
    } catch (error) {
        logToConsole(`[HL Pro] Could not verify barrier +${config.barrier} on ${symbol}: ${error.message}`, 'error-msg');
        hlProToggleAuto(false, 'the barrier could not be verified.');
        return false;
    }
    try {
        if (!isAutoTradingHLPro || marketDropdown.value !== symbol
            || !optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) return false;
        if (isTradingLocked()) {
            logToConsole(tradingLockMessage(), 'error-msg');
            hlProToggleAuto(false, 'trading is locked.');
            return false;
        }
        const rejectedIndex = quotes.findIndex(response => !response || !response.proposal);
        if (rejectedIndex !== -1) {
            const response = quotes[rejectedIndex];
            const reason = response && response.error && response.error.message ? response.error.message : 'no proposal returned';
            logToConsole(`[HL Pro] Deriv rejected the XML barrier +${config.barrier} for ${contractLabels[rejectedIndex]} on ${symbol}: ${reason}. No contracts were sent.`, 'error-msg');
            hlProToggleAuto(false, 'Deriv rejected the configured barrier.');
            return false;
        }

        const token = `HLPRO_${Date.now()}_${++hlProTokenSequence}`;
        const cycle = hlProCycle = {
            token, symbol, direction, stake: config.stake, duration: config.duration, barrier: config.barrier,
            pendingBuys: 0, opened: 0, errors: 0, net: 0, pnlIncomplete: false, openIds: new Set(), sendingComplete: false
        };
        challengeBatchExpectedCounts[token] = contractTypes.length;
        batchSyncExpected[token] = contractTypes.length;

        for (const contractType of contractTypes) {
            cycle.pendingBuys += 1;
            try {
                optionsWebSocket.send(JSON.stringify({
                    buy: 1,
                    price: config.stake,
                    subscribe: 1,
                    parameters: {
                        amount: config.stake,
                        basis: 'stake',
                        contract_type: contractType,
                        currency: currencyText.textContent || 'USD',
                        duration: config.duration,
                        duration_unit: 't',
                        underlying_symbol: symbol,
                        barrier: `+${config.barrier}`
                    },
                    passthrough: { bulkRunId: token }
                }));
            } catch (error) {
                hlProRecordBuyError(token, `could not send ${contractType}: ${error.message}`);
            }
        }
        cycle.sendingComplete = true;
        logToConsole(`[HL Pro] ${direction} signal: submitted ${contractLabels.join(' then ')} at $${config.stake.toFixed(2)} each, ${config.duration} ticks, +${config.barrier} barrier on ${symbol}.`, 'success-msg');
        hlProArmWatchdog(cycle);
        hlProMaybeFinishCycle();
        return true;
    } finally {
        hlProCheckingBarrier = false;
        hlProRender();
    }
}

function hlProOnReceipt(contractId, token) {
    const cycle = hlProCycle;
    if (!cycle || cycle.token !== token) return;
    cycle.pendingBuys = Math.max(0, cycle.pendingBuys - 1);
    cycle.opened += 1;
    cycle.openIds.add(contractId);
    hlProActiveContractIds.add(contractId);
    hlProMaybeFinishCycle();
    hlProRender();
}

function hlProRecordBuyError(token, message) {
    if (challengeBatchExpectedCounts[token] !== undefined) {
        challengeBatchExpectedCounts[token] -= 1;
        if (challengeBatchExpectedCounts[token] <= 0) delete challengeBatchExpectedCounts[token];
    }
    if (batchSyncExpected[token] !== undefined) {
        batchSyncExpected[token] -= 1;
        if (batchSyncExpected[token] <= 0) delete batchSyncExpected[token];
    }
    const cycle = hlProCycle;
    if (cycle && cycle.token === token) {
        cycle.pendingBuys = Math.max(0, cycle.pendingBuys - 1);
        cycle.errors += 1;
        if (isAutoTradingHLPro) hlProToggleAuto(false, 'a contract was rejected.');
    }
    logToConsole(`[HL Pro] A contract could not be opened: ${message}`, 'error-msg');
    hlProMaybeFinishCycle();
    hlProRender();
}

function hlProHandleBuyError(incoming) {
    const token = incoming.echo_req && incoming.echo_req.passthrough && incoming.echo_req.passthrough.bulkRunId;
    if (token) hlProRecordBuyError(token, incoming.error && incoming.error.message ? incoming.error.message : 'unknown buy error');
}

function hlProOnSettled(contract) {
    if (!hlProActiveContractIds.has(contract.contract_id)) return;
    hlProActiveContractIds.delete(contract.contract_id);
    const cycle = hlProCycle;
    const profit = Number(contract.profit);
    const hasProfit = Number.isFinite(profit);
    const value = hasProfit ? profit : 0;
    if (hasProfit) hlProStats.net += value;
    else {
        hlProStats.pnlIncomplete += 1;
        if (cycle) cycle.pnlIncomplete = true;
        logToConsole(`[HL Pro] Contract ${contract.contract_id} settled without a valid profit amount; P/L totals are incomplete.`, 'error-msg');
    }
    if (contract.status === 'won') hlProStats.won += 1;
    else hlProStats.lost += 1;
    if (cycle && cycle.openIds.has(contract.contract_id)) {
        cycle.openIds.delete(contract.contract_id);
        if (hasProfit) cycle.net += value;
        logToConsole(hasProfit
            ? `[HL Pro] ${contract.status === 'won' ? 'Won' : 'Lost'} leg settled: ${value >= 0 ? '+' : ''}${value.toFixed(2)}.`
            : `[HL Pro] ${contract.status === 'won' ? 'Won' : 'Lost'} leg settled; profit was unavailable.`,
        hasProfit ? (value >= 0 ? 'success-msg' : 'error-msg') : 'error-msg');
    }
    hlProMaybeFinishCycle();
    hlProRender();
}

function hlProMaybeFinishCycle() {
    const cycle = hlProCycle;
    if (!cycle || !cycle.sendingComplete || cycle.pendingBuys > 0 || cycle.openIds.size > 0) return;
    clearTimeout(hlProWatchdog);
    hlProWatchdog = null;
    hlProCycle = null;
    if (cycle.opened === 2 && cycle.errors === 0) {
        hlProStats.pairs += 1;
        if (cycle.pnlIncomplete) logToConsole('[HL Pro] Pair settled, but at least one leg did not report profit; pair P/L is incomplete.', 'error-msg');
        else logToConsole(`[HL Pro] Pair settled: net ${cycle.net >= 0 ? '+' : ''}${cycle.net.toFixed(2)}.`, cycle.net >= 0 ? 'success-msg' : 'error-msg');
    } else {
        logToConsole(`[HL Pro] Pair ended with ${cycle.opened} contract(s) opened and ${cycle.errors} rejected. Auto-mode remains stopped.`, 'warning-msg');
    }
    hlProUpStreak = 0;
    hlProDownStreak = 0;
    hlProPreviousPrice = hlProCurrentPrice;
    hlProSignal = isAutoTradingHLPro ? 'SCANNING' : 'STOPPED';
    hlProRender();
}

function hlProArmWatchdog(cycle) {
    clearTimeout(hlProWatchdog);
    const timeout = Math.max(30000, cycle.duration * 3000 + 20000);
    hlProWatchdog = setTimeout(() => {
        if (hlProCycle !== cycle) return;
        if (isAutoTradingHLPro) hlProToggleAuto(false, 'the pair did not settle on time.');
        if (optionsWebSocket && optionsWebSocket.readyState === WebSocket.OPEN) {
            try {
                cycle.openIds.forEach(id => optionsWebSocket.send(JSON.stringify({ proposal_open_contract: 1, contract_id: id, subscribe: 1 })));
            } catch (error) {
                logToConsole(`[HL Pro] Could not request a contract status update: ${error.message}`, 'error-msg');
            }
        }
        logToConsole(`[HL Pro] Still waiting for ${cycle.openIds.size} settlement(s) and ${cycle.pendingBuys} buy response(s). Auto-mode stopped; no new pair will be sent until this cycle resolves.`, 'error-msg');
        hlProRender();
    }, timeout);
}

function hlProToggleAuto(state, reason) {
    if (state && isTradingLocked()) {
        logToConsole(tradingLockMessage(), 'error-msg');
        return;
    }
    if (state && hlProCheckingBarrier) {
        logToConsole('[HL Pro] Wait for the current barrier check to finish before restarting.', 'warning-msg');
        return;
    }
    if (state && (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN)) {
        logToConsole('[HL Pro] Connect the live stream before starting.', 'error-msg');
        return;
    }
    if (state && !marketDropdown.value) {
        logToConsole('[HL Pro] Select a market before starting.', 'error-msg');
        return;
    }
    if (state && marketDropdown.value !== HL_PRO_XML_SYMBOL) {
        logToConsole(`[HL Pro] The supplied XML is configured for ${HL_PRO_XML_SYMBOL}. Select that market before starting.`, 'error-msg');
        return;
    }
    if (state && hlProCycle) {
        logToConsole('[HL Pro] The previous pair is still unresolved; wait for its results before restarting.', 'warning-msg');
        return;
    }
    if (state) {
        const config = hlProConfig();
        if (config.error) {
            logToConsole(`[HL Pro] ${config.error}`, 'error-msg');
            return;
        }
    }
    const wasRunning = isAutoTradingHLPro;
    isAutoTradingHLPro = state;
    if (btnToggleAutoHLPro) {
        btnToggleAutoHLPro.textContent = state ? 'Stop HL Pro' : 'Start HL Pro';
        btnToggleAutoHLPro.classList.toggle('stream-active', state);
    }
    [hlProStakeInput, hlProDurationInput, hlProBarrierInput, hlProConfirmationInput].forEach(input => {
        if (input) input.disabled = state;
    });
    if (state) {
        const config = hlProConfig();
        hlProUpStreak = 0;
        hlProDownStreak = 0;
        hlProTicksAnalyzed = 0;
        hlProPreviousPrice = hlProCurrentPrice;
        hlProSignal = hlProPreviousPrice === null ? 'COLLECTING TICKS' : 'SCANNING';
        logToConsole(`[HL Pro] Started on ${marketDropdown.value}: waiting for ${config.confirmation} consecutive ${config.confirmation === 1 ? 'direction tick' : 'direction ticks'}, then submitting a Higher/Lower pair.`, 'success-msg');
    } else if (wasRunning) {
        logToConsole(`[HL Pro] Auto-mode stopped${reason ? ` - ${reason}` : ''}.${hlProCycle ? ' The open pair will continue to settle.' : ''}`, 'system-msg');
    }
    hlProRender();
}

function hlProSetReady(isReady) {
    if (btnToggleAutoHLPro) btnToggleAutoHLPro.disabled = !isReady;
    if (!isReady) {
        if (isAutoTradingHLPro) hlProToggleAuto(false, 'stream disconnected.');
        if (hlProCycle) {
            clearTimeout(hlProWatchdog);
            hlProCycle.openIds.forEach(id => hlProActiveContractIds.delete(id));
            delete challengeBatchExpectedCounts[hlProCycle.token];
            delete batchSyncExpected[hlProCycle.token];
            delete batchSyncEntries[hlProCycle.token];
            logToConsole('[HL Pro] Stream disconnected during a pair. Pair tracking was cleared; check open positions before restarting.', 'error-msg');
            hlProCycle = null;
        }
    }
    hlProRender();
}

if (btnToggleAutoHLPro) btnToggleAutoHLPro.addEventListener('click', () => hlProToggleAuto(!isAutoTradingHLPro));
marketDropdown.addEventListener('change', () => {
    if (isAutoTradingHLPro) hlProToggleAuto(false, 'market changed.');
    hlProCurrentSymbol = marketDropdown.value || null;
    hlProResetSignal();
});
hlProRender();

// ---  LEDGER DOM DATA  ---
function handlePurchaseReceipt(buyReceipt, passthrough, ledgerPassthrough) {
    if (!buyReceipt || !buyReceipt.contract_id) return;
    logToConsole(`[Receipt] ID: ${buyReceipt.contract_id} | ${buyReceipt.shortcode}`, "success-msg");

    if (passthrough && passthrough.bulkRunId && passthrough.bulkRunId.startsWith("EDGE_")) {
        edgeActiveContractIds.add(buyReceipt.contract_id);
    }
    if (passthrough && passthrough.bulkRunId && passthrough.bulkRunId.startsWith("BULK_DIFF_")) {
        tnActiveContractIds.add(buyReceipt.contract_id);
    }
    if (passthrough && passthrough.bulkRunId && passthrough.bulkRunId.startsWith("BULK_OVER2_")) {
        over2ActiveContractIds.add(buyReceipt.contract_id);
    }
    if (passthrough && passthrough.bulkRunId && passthrough.bulkRunId.startsWith("PATTERN_OU_")) {
        patternOuActiveContractIds.add(buyReceipt.contract_id);
        patternBurstOnReceipt(PATTERN_BURST_POU, buyReceipt.contract_id, passthrough.bulkRunId);
    }
    if (passthrough && passthrough.bulkRunId && passthrough.bulkRunId.startsWith("PATTERN_O1U8_")) {
        patternO1U8ActiveContractIds.add(buyReceipt.contract_id);
        patternBurstOnReceipt(PATTERN_BURST_PO18, buyReceipt.contract_id, passthrough.bulkRunId);
    }
    if (passthrough && passthrough.bulkRunId && passthrough.bulkRunId.startsWith("SENTINEL_")) {
        sentinelActiveContractIds.add(buyReceipt.contract_id);
        sentinelOnReceipt(buyReceipt.contract_id, passthrough.bulkRunId);
    }
    if (passthrough && passthrough.bulkRunId && passthrough.bulkRunId.startsWith("UNDEREDGE_")) {
        underEdgeActiveContractIds.add(buyReceipt.contract_id);
        underEdgeOnReceipt(buyReceipt.contract_id, passthrough.bulkRunId);
    }
    if (passthrough && passthrough.bulkRunId && passthrough.bulkRunId.startsWith("RISEFALL_")) {
        rfActiveContractIds.add(buyReceipt.contract_id);
    }
    if (passthrough && passthrough.bulkRunId && passthrough.bulkRunId.startsWith("HEDGE_")) {
        hgContractToRun[buyReceipt.contract_id] = passthrough.bulkRunId;
    }
    if (passthrough && passthrough.bulkRunId && passthrough.bulkRunId.startsWith("RUNFLIP_")) {
        flipOnReceipt(buyReceipt.contract_id, passthrough.bulkRunId);
    }
    if (passthrough && passthrough.bulkRunId && passthrough.bulkRunId.startsWith("PBEAST_")) {
        beastOnReceipt(buyReceipt.contract_id, passthrough.bulkRunId);
    }
    if (passthrough && passthrough.bulkRunId && passthrough.bulkRunId.startsWith("MAGIC_")) {
        mrOnReceipt(buyReceipt.contract_id, passthrough.bulkRunId);
    }
    const isBulkRfRow = !!(passthrough && passthrough.bulkRunId && passthrough.bulkRunId.startsWith("BULK_RF_"));
    const isHlProRow = !!(passthrough && passthrough.bulkRunId && passthrough.bulkRunId.startsWith("HLPRO_"));
    if (isHlProRow) hlProOnReceipt(buyReceipt.contract_id, passthrough.bulkRunId);
    if (isBulkRfRow) {
        brfOnReceipt(buyReceipt.contract_id, passthrough.bulkRunId, buyReceipt.shortcode);
    }

    if (buyReceipt.balance_after) {
        balanceText.textContent = buyReceipt.balance_after.toLocaleString(undefined, { minimumFractionDigits: 2 });
    }

    if (emptyRow) emptyRow.remove();

    const shortcode = String(buyReceipt.shortcode || '');
    const isOver = shortcode.includes("DIGITOVER") || shortcode.includes("RUNHIGH")
        || ((isBulkRfRow || isHlProRow) && /^CALL/.test(shortcode));
    const isUnder = shortcode.includes("DIGITUNDER") || shortcode.includes("RUNLOW")
        || ((isBulkRfRow || isHlProRow) && /^PUT/.test(shortcode));
    const directionArrow = isOver 
        ? `<span style="color: var(--accent-green); font-weight: bold; font-size: 1.1rem;">↗</span>` 
        : isUnder
            ? `<span style="color: var(--accent-red); font-weight: bold; font-size: 1.1rem;">↘</span>`
            : `<span style="color: var(--text-secondary); font-weight: bold; font-size: 1.1rem;">→</span>`;

    const marketRaw = marketDropdown.value || "";
    const marketBadge = (isBulkRfRow && /^stp/i.test(marketRaw)) ? "STEP" : (marketRaw.includes("10") ? "10s" : "100s"); 

    const tr = document.createElement('tr');
    tr.id = `contract-row-${buyReceipt.contract_id}`;
    tr.dataset.batchKey = (ledgerPassthrough && ledgerPassthrough.bulkRunId) ? ledgerPassthrough.bulkRunId : `SOLO_${buyReceipt.contract_id}`;
    tr.innerHTML = `
        <td>
            <div class="type-cell-wrapper">
                <span class="market-mini-badge">${marketBadge}</span>
                ${directionArrow}
            </div>
        </td>
        <td>
            <div class="spot-row">
                <span class="dot entry-dot"></span>
                <span class="row-entry-price">--.--</span>
            </div>
            <div class="spot-row">
                <span class="dot exit-dot"></span>
                <span class="row-exit-digit">--.--</span>
            </div>
        </td>
        <td class="price-col">
            <div class="row-buy-price">${parseFloat(buyReceipt.buy_price || tradeStakeOU.value).toFixed(2)} USD</div>
            <div class="row-profit-loss" style="color: var(--text-secondary);">--.--</div>
        </td>
    `;
    ledgerBody.insertBefore(tr, ledgerBody.firstChild);
}
// Contract stream updates are queued and processed in their own task so a burst of them
// (one per open contract, every tick) can never sit in front of the next tick message.
// Intermediate "open" updates are coalesced to the latest one per contract; settled
// (won/lost) updates are never dropped.
let pendingContractUpdates = [];
let contractFlushScheduled = false;

function queueContractUpdate(contract) {
    if (!contract || !contract.contract_id) return;
    pendingContractUpdates.push(contract);
    if (!contractFlushScheduled) {
        contractFlushScheduled = true;
        setTimeout(flushContractUpdates, 0);
    }
}

function flushContractUpdates() {
    contractFlushScheduled = false;
    const batch = pendingContractUpdates;
    pendingContractUpdates = [];

    const settledIds = new Set();
    for (const c of batch) {
        if (c.status === "won" || c.status === "lost") settledIds.add(c.contract_id);
    }
    const latestOpen = new Map();
    for (const c of batch) {
        if (c.status !== "won" && c.status !== "lost" && !settledIds.has(c.contract_id)) {
            latestOpen.set(c.contract_id, c);
        }
    }
    const emittedOpen = new Set();
    for (const c of batch) {
        if (c.status === "won" || c.status === "lost") {
            handleContractUpdate(c);
        } else if (latestOpen.get(c.contract_id) === c && !emittedOpen.has(c.contract_id)) {
            emittedOpen.add(c.contract_id);
            handleContractUpdate(c);
        }
    }
}

// Same-tick check: once every contract of a bulk batch has reported its entry tick, log
// whether they all entered on the same tick, or exactly how they split (per contract type).
const batchSyncExpected = {};
const batchSyncEntries = {};

function trackBatchEntry(batchKey, contract) {
    const expected = batchSyncExpected[batchKey];
    if (!expected) return;
    const entryTime = contract.entry_tick_time ?? contract.entry_spot_time;
    if (entryTime === undefined || entryTime === null) return;

    const entries = batchSyncEntries[batchKey] || (batchSyncEntries[batchKey] = new Map());
    if (entries.has(contract.contract_id)) return;
    entries.set(contract.contract_id, { t: entryTime, type: contract.contract_type || "?" });
    if (entries.size < expected) return;

    const byTick = new Map();
    for (const { t, type } of entries.values()) {
        if (!byTick.has(t)) byTick.set(t, {});
        byTick.get(t)[type] = (byTick.get(t)[type] || 0) + 1;
    }
    const describe = (counts) => Object.entries(counts).map(([type, n]) => `${n} ${type}`).join(" + ");
    if (byTick.size === 1) {
        logToConsole(`[Sync] ${batchKey}: all ${expected} contracts entered on the SAME tick.`, "success-msg");
    } else {
        const parts = [...byTick.entries()].sort((a, b) => a[0] - b[0])
            .map(([t, counts]) => `tick ${t}: ${describe(counts)}`);
        logToConsole(`[Sync] ${batchKey}: SPLIT across ${byTick.size} entry ticks \u2014 ${parts.join(" | ")}`, "error-msg");
    }
    delete batchSyncExpected[batchKey];
    delete batchSyncEntries[batchKey];
}

function handleContractUpdate(contract) {
    if (!contract || !contract.contract_id) return;
    if (typeof hgSyncCountdown === 'function') hgSyncCountdown(contract);
    if (typeof sbOnContract === 'function') sbOnContract(contract);
    if (typeof hvOnContract === 'function') hvOnContract(contract);
    if (typeof autoCashOutCheck === 'function') autoCashOutCheck(contract);
    if (typeof rfCountdownUpdate === 'function') rfCountdownUpdate(contract);
    if (typeof brfCdContract === 'function') brfCdContract(contract);
    logToConsole(`[Stream] Contract ${contract.contract_id} \u2192 status: ${contract.status ?? 'n/a'}, profit: ${contract.profit ?? 'n/a'}, is_expired: ${contract.is_expired ?? 'n/a'}`, "system-msg");

    if (contract.status === "won" || contract.status === "lost") {
        if (tnActiveContractIds.has(contract.contract_id)) {
            tnActiveContractIds.delete(contract.contract_id);
            tnBatchOpenCount = Math.max(0, tnBatchOpenCount - 1);

            if (tnBatchOpenCount === 0) {
                const useLoopModeTN = loopUntilTargetTNCheckbox && loopUntilTargetTNCheckbox.checked;
                if (isAutoModeTN && (useLoopModeTN || totalTradesExecutedTN < parseInt(maxTradesTN.value))) {
                    if (useLoopModeTN) {
                        tnLoopCycleCount++;
                        if (tnLoopCycleCountDisplay) tnLoopCycleCountDisplay.textContent = tnLoopCycleCount;
                        logToConsole(`[Loop Mode] Differs cycle ${tnLoopCycleCount} fired. Continuing until session target is hit...`, "system-msg");
                    }
                    executeBulkDiffers();
                } else if (isAutoModeTN) {
                    logToConsole("Max Differs runs reached.");
                    toggleAutoTN(false);
                }
            }
        }
        if (over2ActiveContractIds.has(contract.contract_id)) {
            over2ActiveContractIds.delete(contract.contract_id);
            over2BatchOpenCount = Math.max(0, over2BatchOpenCount - 1);
            if (over2BatchOpenCount === 0) bulkOver2Cooldown = false;
        }
        if (patternOuActiveContractIds.has(contract.contract_id)) {
            patternOuActiveContractIds.delete(contract.contract_id);
            patternBurstOnSettled(PATTERN_BURST_POU, contract);
        }
        if (patternO1U8ActiveContractIds.has(contract.contract_id)) {
            patternO1U8ActiveContractIds.delete(contract.contract_id);
            patternBurstOnSettled(PATTERN_BURST_PO18, contract);
        }
        if (sentinelActiveContractIds.has(contract.contract_id)) {
            sentinelActiveContractIds.delete(contract.contract_id);
            sentinelOnSettled(contract);
        }
        if (underEdgeActiveContractIds.has(contract.contract_id)) {
            underEdgeActiveContractIds.delete(contract.contract_id);
            underEdgeOnSettled(contract);
        }
        if (rfActiveContractIds.has(contract.contract_id)) {
            rfActiveContractIds.delete(contract.contract_id);
            rfCooldown = false;
        }
        if (hlProActiveContractIds.has(contract.contract_id)) hlProOnSettled(contract);
        if (bulkRfActiveContractIds.has(contract.contract_id)) {
            brfOnSettled(contract);
        }
        if (flipActive.has(contract.contract_id)) {
            flipOnSettled(contract);
        }
        if (beastActive.has(contract.contract_id)) {
            beastOnSettled(contract);
        }
        if (mrActive.has(contract.contract_id)) {
            mrOnSettled(contract);
        }
        if (hgContractToRun[contract.contract_id]) {
            handleHedgeContractSettled(contract);
        }
    }

    const row = document.getElementById(`contract-row-${contract.contract_id}`);
    if (!row) {
        logToConsole(`[Stream] Contract ${contract.contract_id} update arrived but no matching ledger row exists \u2014 dropped.`, "error-msg");
        return;
    }

    if (row.dataset.batchKey) trackBatchEntry(row.dataset.batchKey, contract);

    const currencySymbol = contract.currency || "USD";

    // Update Buy Price row text if available
    if (contract.buy_price) {
        row.querySelector('.row-buy-price').textContent = `${parseFloat(contract.buy_price).toFixed(2)} ${currencySymbol}`;
    }

    // Update Entry Spot visual text
    if (contract.entry_spot) {
        row.querySelector('.row-entry-price').textContent = formatSpot(
            contract.entry_spot_display_value ?? contract.entry_tick_display_value,
            contract.entry_spot, contract.underlying_symbol || contract.underlying);
    }

    // Update Exit or Current Spot text in real-time
    // Bulk Rise/Fall rows: the running spot used to start updating BEFORE the contract had entered
    // (the tick you fired on, then the entry tick itself), so you saw extra movement. Now the cell
    // only moves on the ticks that actually count: tick 1, tick 2, ... up to the exit tick.
    let brfHoldSpot = false;
    const isBrfLedgerRow = String(row.dataset.batchKey || '').startsWith('BULK_RF_');
    if (isBrfLedgerRow && contract.status !== "won" && contract.status !== "lost") {
        const et = Number(contract.entry_tick_time), ct = Number(contract.current_spot_time);
        if (!(contract.entry_spot && et > 0 && ct > et)) brfHoldSpot = true;
    }
    if (!brfHoldSpot && (contract.exit_spot || contract.current_spot)) {
        const activeSpot = contract.exit_spot || contract.current_spot;
        const spotText = formatSpot(
            contract.exit_spot ? (contract.exit_spot_display_value ?? contract.exit_tick_display_value)
                               : contract.current_spot_display_value,
            activeSpot, contract.underlying_symbol || contract.underlying);
        // Bold the last character: that is the digit Over/Under/Differs contracts settle on.
        const exitCell = row.querySelector('.row-exit-digit');
        exitCell.textContent = "";
        exitCell.append(spotText.slice(0, -1));
        const lastChar = document.createElement('b');
        lastChar.textContent = spotText.slice(-1);
        exitCell.appendChild(lastChar);
        if (isBrfLedgerRow) {
            const dm = /_(\d+)T_/.exec(String(contract.shortcode || ''));
            const total = dm ? parseInt(dm[1], 10) : null;
            if (total) {
                const et = Number(contract.entry_tick_time);
                const settled = contract.status === "won" || contract.status === "lost" || !!contract.exit_spot;
                const k = settled ? total : Math.min(total, brfCdEpochs.filter(e => e > et).length);
                const tag = document.createElement('small');
                tag.style.cssText = 'margin-left:6px;opacity:.7;';
                tag.textContent = `(tick ${k}/${total})`;
                exitCell.appendChild(tag);
            }
        }
    }

    // Update Profit/Loss visualization colors and strings
    if (contract.profit !== undefined) {
        const profitValue = parseFloat(contract.profit);
        const profitCell = row.querySelector('.row-profit-loss');

        if (contract.status === "open") {
            profitCell.textContent = `${profitValue >= 0 ? '+' : ''}${profitValue.toFixed(2)} ${currencySymbol}`;
            profitCell.style.color = profitValue >= 0 ? "var(--accent-green)" : "var(--accent-red)";
        } else if (contract.status === "won") {
            profitCell.textContent = `${profitValue >= 0 ? '+' : ''}${profitValue.toFixed(2)} ${currencySymbol}`;
            profitCell.className = "row-profit-loss text-win";
            profitCell.style.color = "var(--text-primary)";
        } else if (contract.status === "lost") {
            profitCell.textContent = `${profitValue.toFixed(2)} ${currencySymbol}`;
            profitCell.className = "row-profit-loss text-loss";
            profitCell.style.color = "var(--accent-red)";
        }

        if ((contract.status === "won" || contract.status === "lost") && row.dataset.settled !== "1") {
            row.dataset.settled = "1";
            totalSessionProfit += profitValue;
            updateSessionProfitUI();
            checkTPSLHit();
            showPnlToast(calculateLedgerTotal());

            if (edgeActiveContractIds.has(contract.contract_id)) {
                edgeActiveContractIds.delete(contract.contract_id);
                handleEdgeTradeSettled(profitValue);
            }
        }
    }

    if (contract.status === "won" || contract.status === "lost") {
        if (optionsWebSocket && optionsWebSocket.readyState === WebSocket.OPEN && contract.id) {
            optionsWebSocket.send(JSON.stringify({
                "forget": contract.id
            }));
            logToConsole(`[Cleanup] Sent forget handshake for subscription ID: ${contract.id}`);
        }
    }
}

// --- INTERFACE CONTROL HANDLERS ---
btnBuyEO.addEventListener('click', executeContractEO);
btnBuyOU.addEventListener('click', executeBulkOverUnderPair);

btnToggleAutoEO.addEventListener('click', () => toggleAutoEO(!isAutoTradingEO));
function toggleAutoEO(state) {
    if (state && isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        return;
    }
    isAutoTradingEO = state;
    btnToggleAutoEO.textContent = state ? "Stop Auto Mode" : "Start Auto-Mode";
    btnToggleAutoEO.classList.toggle('stream-active', state);
    btnBuyEO.disabled = state;
    if(state) logToConsole("EO Auto-Mode Active.", "success-msg");
}

// Shared guard for "keep trading until session target" loop mode: refuses to
// start unless the Session Tracker is actively running, since without it
// there's no daily target for the loop to stop at.
function canStartLoopMode(checkboxEl, label) {
    if (!checkboxEl || !checkboxEl.checked) return true;
    if (!sessionState.active) {
        logToConsole(`[${label}] "Keep trading until target" is checked but the Session Tracker isn't running. Start the Session Tracker first, or uncheck the loop option.`, "error-msg");
        return false;
    }
    return true;
}

btnToggleAutoOU.addEventListener('click', () => toggleAutoOU(!isAutoTradingOU));
function toggleAutoOU(state) {
    if (state && isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        return;
    }
    if (state && !canStartLoopMode(loopUntilTargetOUCheckbox, "Bulk OU")) return;
    if (state && singleTriggerOUCheckbox && singleTriggerOUCheckbox.checked) {
        // Wait for the digits typed in the Prediction OVER and Prediction UNDER boxes.
        const overD = parseInt(predOverInput.value, 10);
        const underD = parseInt(predUnderInput.value, 10);
        const picked = [...new Set([overD, underD].filter(d => Number.isInteger(d) && d >= 0 && d <= 9))];
        if (!picked.length) {
            logToConsole("[Bulk OU] Enter your Prediction OVER and UNDER digits first.", "error-msg");
            return;
        }
        OU_SINGLE_TRIGGER_DIGITS = picked;
    }
    isAutoTradingOU = state;
    btnToggleAutoOU.textContent = state ? "Stop Auto Bulk Mode" : "Start Auto Bulk Mode";
    btnToggleAutoOU.classList.toggle('stream-active', state);
    
    predOverInput.disabled = state;
    predUnderInput.disabled = state;
    tradeStakeOU.disabled = state;
    tradeDurationOU.disabled = state;
    maxTradesOUInput.disabled = state;
    if (patternTriggerOUCheckbox) patternTriggerOUCheckbox.disabled = state;
    if (singleTriggerOUCheckbox) singleTriggerOUCheckbox.disabled = state;
    if (ouSmartCheckbox) ouSmartCheckbox.disabled = state;
    if (ouAutoCheckbox) ouAutoCheckbox.disabled = state;
    if (loopUntilTargetOUCheckbox) loopUntilTargetOUCheckbox.disabled = state;

    const usePatternTriggerOU = patternTriggerOUCheckbox && patternTriggerOUCheckbox.checked;
    const useSingleTriggerOU = singleTriggerOUCheckbox && singleTriggerOUCheckbox.checked;
    const useLoopModeOU = loopUntilTargetOUCheckbox && loopUntilTargetOUCheckbox.checked;

    if(state) {
        autoBulkCooldown = false; 
        totalTradesExecutedOU = 0; 
        ouPatternMatchLabel = null;
        ouLoopCycleCount = 0;
        if (ouLoopCycleCountDisplay) ouLoopCycleCountDisplay.textContent = '0';
        if (useLoopModeOU) {
            if (ouLoopStatus) ouLoopStatus.style.display = 'flex';
            if (ouLoopStatusText) { ouLoopStatusText.textContent = 'Running'; ouLoopStatusText.className = 'success-msg'; }
        } else {
            if (ouLoopStatus) ouLoopStatus.style.display = 'none';
        }
        if (ouAutoActive()) {
            ouAutoStart();
        } else if (ouSmartActive()) {
            logToConsole(`Bulk Auto-Mode Started (Smart decision${useLoopModeOU ? ', Loop Until Target' : ''}). It will choose a single-digit or two-digit trigger from the data and fire ${maxTradesOUInput.value} Over/Under pairs only when a trigger with a proven edge occurs.`, "success-msg");
            ouSmart.waitTicks = 0; ouSmart.waitSince = Date.now();
            ouSmartLoadHistory(); ouSmartLoadQuotes();
        } else if (useSingleTriggerOU) {
            recentDigitHistory = [];
            if (ouPatternStatus) ouPatternStatus.style.display = 'flex';
            if (ouPatternDigitHistoryDisplay) ouPatternDigitHistoryDisplay.textContent = '--';
            if (ouPatternLastMatchDisplay) ouPatternLastMatchDisplay.textContent = 'None';
            logToConsole(`Bulk Auto-Mode Started (Wait for OVER ${predOverInput.value} or UNDER ${predUnderInput.value}${useLoopModeOU ? ', Loop Until Target' : ''}). Will fire ${maxTradesOUInput.value} Over/Under pairs as soon as a ${predOverInput.value} or a ${predUnderInput.value} appears.`, "success-msg");
        } else if (usePatternTriggerOU) {
            recentDigitHistory = [];
            if (ouPatternStatus) ouPatternStatus.style.display = 'flex';
            if (ouPatternDigitHistoryDisplay) ouPatternDigitHistoryDisplay.textContent = '--';
            if (ouPatternLastMatchDisplay) ouPatternLastMatchDisplay.textContent = 'None';
            logToConsole(`Bulk Auto-Mode Started (Pattern Trigger${useLoopModeOU ? ', Loop Until Target' : ''}). Waiting for ${predOverInput.value} / ${predUnderInput.value} to land back-to-back (either order, or the same digit twice) before firing ${maxTradesOUInput.value} Over/Under pairs.`, "success-msg");
        } else if (useLoopModeOU) {
            logToConsole(`Bulk Auto-Mode Started (Loop Until Target). Will keep firing ${maxTradesOUInput.value} Over/Under pairs on qualifying ticks until today's session target is hit.`, "success-msg");
        } else {
            if (ouPatternStatus) ouPatternStatus.style.display = 'none';
            logToConsole(`Bulk Auto-Mode Started. Will fire ${maxTradesOUInput.value} Over/Under pairs on the next qualifying tick, then auto-stop.`, "success-msg");
        }
    } else {
        if (ouPatternStatus) ouPatternStatus.style.display = 'none';
        if (ouLoopStatus) ouLoopStatus.style.display = 'none';
    }
}

btnBuyOUD.addEventListener('click', executeBulkOnlyUpsDownsPair);
btnToggleAutoOUD.addEventListener('click', () => toggleAutoOUD(!isAutoTradingOUD));
function toggleAutoOUD(state) {
    if (state && isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        return;
    }
    if (state && !canStartLoopMode(loopUntilTargetOUDCheckbox, "Bulk OUD")) return;
    isAutoTradingOUD = state;
    btnToggleAutoOUD.textContent = state ? "Stop Auto Bulk Mode" : "Auto Bulk Mode";
    btnToggleAutoOUD.classList.toggle('stream-active', state);

    tradeStakeOUD.disabled = state;
    tradeDurationOUD.disabled = state;
    maxTradesOUDInput.disabled = state;
    if (loopUntilTargetOUDCheckbox) loopUntilTargetOUDCheckbox.disabled = state;

    const useLoopModeOUD = loopUntilTargetOUDCheckbox && loopUntilTargetOUDCheckbox.checked;

    if (state) {
        autoBulkCooldownOUD = false;
        totalTradesExecutedOUD = 0;
        oudLoopCycleCount = 0;
        if (oudLoopCycleCountDisplay) oudLoopCycleCountDisplay.textContent = '0';
        if (useLoopModeOUD) {
            if (oudLoopStatus) oudLoopStatus.style.display = 'flex';
            if (oudLoopStatusText) { oudLoopStatusText.textContent = 'Running'; oudLoopStatusText.className = 'success-msg'; }
            logToConsole(`Bulk Auto-Mode Started (Loop Until Target). Will keep firing ${maxTradesOUDInput.value} Only Ups/Only Downs pairs on qualifying ticks until today's session target is hit.`, "success-msg");
        } else {
            if (oudLoopStatus) oudLoopStatus.style.display = 'none';
            logToConsole(`Bulk Auto-Mode Started. Will fire ${maxTradesOUDInput.value} Only Ups/Only Downs pairs on the next qualifying tick, then auto-stop.`, "success-msg");
        }
    } else {
        if (oudLoopStatus) oudLoopStatus.style.display = 'none';
    }
}

const btnBuyTN = document.getElementById("btn-buy-tn");
const btnToggleAutoTN = document.getElementById("btn-toggle-auto-tn");
const tradeStakeTN = document.getElementById("trade-stake-tn");
const tradeDigitTN = document.getElementById("trade-digit-tn");
const maxTradesTN = document.getElementById("max-trades-tn");
const autoPredictTN = document.getElementById("auto-predict-tn");
const predictedDigitTNDisplay = document.getElementById("predicted-digit-tn-display");
const rotateDigitsTNCheckbox = document.getElementById("rotate-digits-tn");
const rotateDigitTNDisplay = document.getElementById("rotate-digit-tn-display");
const DIFFERS_ROTATION_SEQUENCE = [0, 9, 1, 8, 2, 7, 3, 6, 4, 5];
let differsRotationIndex = 0;
const loopUntilTargetTNCheckbox = document.getElementById('loop-until-target-tn');
const tnLoopStatus = document.getElementById('tn-loop-status');
const tnLoopCycleCountDisplay = document.getElementById('tn-loop-cycle-count');
const tnLoopStatusText = document.getElementById('tn-loop-status-text');
let tnLoopCycleCount = 0;

let isAutoModeTN = false;
let totalTradesExecutedTN = 0;

if (autoPredictTN) {
    autoPredictTN.addEventListener('change', () => {
        if (autoPredictTN.checked && rotateDigitsTNCheckbox) rotateDigitsTNCheckbox.checked = false;
        tradeDigitTN.disabled = autoPredictTN.checked;
        if (!autoPredictTN.checked && predictedDigitTNDisplay) predictedDigitTNDisplay.value = '--';
    });
}

if (rotateDigitsTNCheckbox) {
    rotateDigitsTNCheckbox.addEventListener('change', () => {
        if (rotateDigitsTNCheckbox.checked && autoPredictTN) {
            autoPredictTN.checked = false;
            tradeDigitTN.disabled = false;
            if (predictedDigitTNDisplay) predictedDigitTNDisplay.value = '--';
        }
        tradeDigitTN.disabled = rotateDigitsTNCheckbox.checked;
        if (rotateDigitTNDisplay) rotateDigitTNDisplay.value = DIFFERS_ROTATION_SEQUENCE[differsRotationIndex];
    });
}

function executeBulkDiffers() {

    if (isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        if (isAutoModeTN) toggleAutoTN(false);
        return;
    }

    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) {
        logToConsole("Error: WebSocket not connected.", "error-msg");
        return;
    }

    const stake = parseFloat(tradeStakeTN.value);
    let digitStr;
    if (rotateDigitsTNCheckbox && rotateDigitsTNCheckbox.checked) {
        const digit = DIFFERS_ROTATION_SEQUENCE[differsRotationIndex];
        digitStr = digit.toString();
        logToConsole(`[Differs] Rotation digit ${digitStr} (cycle ${differsRotationIndex + 1}/${DIFFERS_ROTATION_SEQUENCE.length}).`, "system-msg");
        differsRotationIndex = (differsRotationIndex + 1) % DIFFERS_ROTATION_SEQUENCE.length;
        if (rotateDigitTNDisplay) rotateDigitTNDisplay.value = DIFFERS_ROTATION_SEQUENCE[differsRotationIndex];
    } else if (autoPredictTN && autoPredictTN.checked) {
        const hotDigit = getHotDigit();
        if (hotDigit === null) {
            logToConsole("[Differs] Not enough tick history yet to predict a digit. Waiting for more ticks.", "error-msg");
            return;
        }
        digitStr = hotDigit.toString();
        if (predictedDigitTNDisplay) predictedDigitTNDisplay.value = digitStr;
        logToConsole(`[Differs] Auto-predicted digit ${digitStr} (hottest over last ${digitFrequencyWindow.length} ticks).`, "system-msg");
    } else {
        digitStr = parseInt(tradeDigitTN.value, 10).toString();
    }
    const duration = parseInt(document.getElementById("trade-duration-tn").value) || 5;
    const batchSize = parseInt(maxTradesTN.value, 10) || 1; // Max Trades Cap doubles as "repeat this many times on this same tick", same pattern as Bulk Over/Under
    const bulkRunToken = "BULK_DIFF_" + Date.now();
    challengeBatchExpectedCounts[bulkRunToken] = batchSize;
    tnBatchOpenCount = batchSize;

    const baseParams = {
        "amount": stake,
        "basis": "stake",
        "currency": currencyText.textContent || "USD",
        "duration": duration,
        "duration_unit": "t",
        "underlying_symbol": marketDropdown.value,
        "barrier": digitStr
    };

    const differPayload = JSON.stringify({
        "buy": 1,
        "price": stake,
        "subscribe": 1,
        "parameters": { ...baseParams, "contract_type": "DIGITDIFF" },
        "passthrough": { "bulkRunId": bulkRunToken }
    });

    const sendStart = performance.now();
    for (let i = 0; i < batchSize; i++) {
        optionsWebSocket.send(differPayload);
    }
    const sendMs = (performance.now() - sendStart).toFixed(1);

    totalTradesExecutedTN += batchSize;
    logToConsole(`[Differs] Fired ${batchSize} Differ ${digitStr} contracts on this tick. (send loop ${sendMs} ms)`, "success-msg");
}


if (btnBuyTN) {
    btnBuyTN.addEventListener("click", executeBulkDiffers);
    console.log("Event listener attached successfully to btn-buy-tn");
} else {
    console.error("CRITICAL: btn-buy-tn not found in the DOM!");
}

if (btnToggleAutoTN) {
    btnToggleAutoTN.addEventListener("click", () => toggleAutoTN(!isAutoModeTN));
}

function toggleAutoTN(state) {
    if (state && isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        return;
    }
    if (state && !canStartLoopMode(loopUntilTargetTNCheckbox, "Differs")) return;

    isAutoModeTN = state;
    btnToggleAutoTN.textContent = state ? "Stop Auto Bulk Mode" : "Auto Bulk Mode";
    btnToggleAutoTN.classList.toggle('stream-active', state);
    if (loopUntilTargetTNCheckbox) loopUntilTargetTNCheckbox.disabled = state;
    if (rotateDigitsTNCheckbox) rotateDigitsTNCheckbox.disabled = state;
    if (autoPredictTN) autoPredictTN.disabled = state;

    const useLoopModeTN = loopUntilTargetTNCheckbox && loopUntilTargetTNCheckbox.checked;

    if (state) {
        totalTradesExecutedTN = 0;
        tnLoopCycleCount = 0;
        if (tnLoopCycleCountDisplay) tnLoopCycleCountDisplay.textContent = '0';
        if (rotateDigitsTNCheckbox && rotateDigitsTNCheckbox.checked) {
            differsRotationIndex = 0;
            if (rotateDigitTNDisplay) rotateDigitTNDisplay.value = DIFFERS_ROTATION_SEQUENCE[0];
        }
        if (useLoopModeTN) {
            if (tnLoopStatus) tnLoopStatus.style.display = 'flex';
            if (tnLoopStatusText) { tnLoopStatusText.textContent = 'Running'; tnLoopStatusText.className = 'success-msg'; }
            logToConsole(`[Differs] Auto Bulk Mode started (Loop Until Target). Will keep firing ${maxTradesTN.value} Differ contracts on qualifying ticks until today's session target is hit.`, "success-msg");
        } else {
            if (tnLoopStatus) tnLoopStatus.style.display = 'none';
            logToConsole(`[Differs] Auto Bulk Mode started. Will fire ${maxTradesTN.value} Differ contracts on the next qualifying tick, then auto-stop.`, "success-msg");
        }
        executeBulkDiffers();
    } else {
        if (tnLoopStatus) tnLoopStatus.style.display = 'none';
        logToConsole("[Differs] Auto Bulk Mode stopped.");
    }
}

// --- OVER 0 / UNDER 9 ---
const btnToggleEdgeRotation = document.getElementById("btn-toggle-edge-rotation");
const edgeSideSelect = document.getElementById("edge-side-select");
const tradeStakeEdge = document.getElementById("trade-stake-edge");
const tradeDurationEdge = document.getElementById("trade-duration-edge");
const takeProfitEdge = document.getElementById("take-profit-edge");
const maxMultiplierEdge = document.getElementById("max-multiplier-edge");
const maxRunsEdge = document.getElementById("max-runs-edge");
const edgeStatusText = document.getElementById("edge-status-text");

let isEdgeRotationActive = false;
let edgeSelectedSide = 'OVER0';
let edgeBaseStake = 0;
let edgeCurrentStake = 0;
let edgeSessionPL = 0;
let edgeOpenTradeCount = 0;
let edgeRunCount = 0;

function setEdgeStatus(text) {
    if (edgeStatusText) edgeStatusText.textContent = text;
}

function stopEdgeRotation(reason) {
    isEdgeRotationActive = false;
    if (btnToggleEdgeRotation) {
        btnToggleEdgeRotation.textContent = "Start Over 0/Under 9";
        btnToggleEdgeRotation.classList.remove('stream-active');
    }
    setEdgeStatus(reason || "Idle");
    logToConsole(`[Over 0 / Under 9] Stopped. ${reason || ""}`, "system-msg");
}

function attemptEdgeFire() {
    const maxRuns = parseInt(maxRunsEdge.value, 10) || 0;
    if (maxRuns > 0 && edgeRunCount >= maxRuns) {
        stopEdgeRotation(`Max runs reached (${edgeRunCount}/${maxRuns}). Session P/L: ${edgeSessionPL >= 0 ? '+' : ''}${edgeSessionPL.toFixed(2)}.`);
        return;
    }

    setEdgeStatus(`Trading ${edgeSelectedSide === 'OVER0' ? 'Over 0' : 'Under 9'}. Stake: ${edgeCurrentStake.toFixed(2)} | Session P/L: ${edgeSessionPL >= 0 ? '+' : ''}${edgeSessionPL.toFixed(2)} | Runs: ${edgeRunCount}/${maxRuns || '∞'}`);

    fireEdgeTrade(edgeSelectedSide);
}

function fireEdgeTrade(side) {
    if (isSessionLocked()) {
        stopEdgeRotation("Stopped - trading locked until next trading day.");
        return;
    }
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) {
        stopEdgeRotation("Stopped - stream disconnected.");
        return;
    }

    edgeOpenTradeCount++;
    edgeRunCount++;
    const bulkRunToken = "EDGE_" + Date.now();
    challengeBatchExpectedCounts[bulkRunToken] = 1;
    const duration = parseInt(tradeDurationEdge.value, 10) || 1;

    optionsWebSocket.send(JSON.stringify({
        "buy": 1,
        "price": edgeCurrentStake,
        "subscribe": 1,
        "parameters": {
            "amount": edgeCurrentStake,
            "basis": "stake",
            "contract_type": side === 'OVER0' ? "DIGITOVER" : "DIGITUNDER",
            "currency": currencyText.textContent || "USD",
            "duration": duration,
            "duration_unit": "t",
            "underlying_symbol": marketDropdown.value,
            "barrier": side === 'OVER0' ? "0" : "9"
        },
        "passthrough": { "bulkRunId": bulkRunToken }
    }));

    logToConsole(`[Over 0 / Under 9] Fired ${side === 'OVER0' ? 'Over 0' : 'Under 9'} at stake ${edgeCurrentStake.toFixed(2)}.`, "success-msg");
}

function handleEdgeTradeSettled(profitValue) {
    edgeOpenTradeCount = Math.max(0, edgeOpenTradeCount - 1);
    edgeSessionPL += profitValue;

    const multiplier = parseFloat(maxMultiplierEdge.value) || 5;
    let nextStake = edgeCurrentStake + profitValue;
    nextStake = Math.max(edgeBaseStake, nextStake);
    if (nextStake > edgeBaseStake * multiplier) {
        logToConsole(`[Over 0 / Under 9] Compounded stake hit the ${multiplier}x safety cap - resetting to base stake.`, "system-msg");
        nextStake = edgeBaseStake;
    }
    edgeCurrentStake = nextStake;

    const tpTarget = parseFloat(takeProfitEdge.value) || 0;
    if (tpTarget > 0 && edgeSessionPL >= tpTarget) {
        stopEdgeRotation(`Strategy take-profit hit (+${edgeSessionPL.toFixed(2)}).`);
        return;
    }

    if (isEdgeRotationActive && edgeOpenTradeCount === 0) {
        attemptEdgeFire();
    }
}

if (btnToggleEdgeRotation) {
    btnToggleEdgeRotation.addEventListener("click", () => {
        if (!isEdgeRotationActive && isTradingLocked()) {
            logToConsole(tradingLockMessage(), "error-msg");
            return;
        }
        if (isEdgeRotationActive) {
            stopEdgeRotation("Stopped by user request.");
        } else {
            edgeSelectedSide = edgeSideSelect ? edgeSideSelect.value : 'OVER0';
            edgeBaseStake = parseFloat(tradeStakeEdge.value) || 1;
            edgeCurrentStake = edgeBaseStake;
            edgeSessionPL = 0;
            edgeOpenTradeCount = 0;
            edgeRunCount = 0;
            isEdgeRotationActive = true;
            btnToggleEdgeRotation.textContent = "Stop Over 0/Under 9";
            btnToggleEdgeRotation.classList.add('stream-active');
            logToConsole(`[Over 0 / Under 9] Started on ${edgeSelectedSide === 'OVER0' ? 'Over 0' : 'Under 9'}.`, "success-msg");
            attemptEdgeFire();
        }
    });
}




document.getElementById("btn-reset-balance").addEventListener("click", () => {
    if (confirm("Are you sure you want to reset your demo balance to 10,000 USD?")) {
        resetDemoBalance();
    }
});

// The Reset button functi
function resetDemoBalance() {
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) {
        logToConsole("Error: WebSocket not connected.", "error-msg");
        return;
    }

    optionsWebSocket.send(JSON.stringify({
        "topup_virtual": 1
    }));
    
    logToConsole("Requesting balance reset...");
}

function updateTradeControlsState(isActive) {
    const isReady = isActive && optionsWebSocket && optionsWebSocket.readyState === WebSocket.OPEN;
    btnBuyEO.disabled = !isReady;
    btnToggleAutoEO.disabled = !isReady;
    btnBuyOU.disabled = !isReady;
    btnToggleAutoOU.disabled = !isReady;
    btnToggleAutoPOU.disabled = !isReady;
    if (btnToggleAutoPO18) btnToggleAutoPO18.disabled = !isReady;
    sentinelSetReady(isReady);
    underEdgeSetReady(isReady);
    if (btnBuyHG) btnBuyHG.disabled = !isReady;
    if (btnHgRefresh) btnHgRefresh.disabled = !isReady;
    if (btnHgExecute) btnHgExecute.disabled = !isReady;
    ['btn-hg-analyze', 'btn-hg-scan'].forEach(id => { const b = document.getElementById(id); if (b) b.disabled = !isReady; });
    if (btnToggleAutoHG) btnToggleAutoHG.disabled = !isReady;
    if (btnBuyRiseRF) btnBuyRiseRF.disabled = !isReady;
    if (btnBuyFallRF) btnBuyFallRF.disabled = !isReady;
    if (btnToggleAutoRF) btnToggleAutoRF.disabled = !isReady;
    btnBuyBulkOver2.disabled = !isReady;
    btnBuyOUD.disabled = !isReady;
    btnToggleAutoOUD.disabled = !isReady;
    if (btnBuyBRF) btnBuyBRF.disabled = !isReady;
    if (btnToggleAutoBRF) btnToggleAutoBRF.disabled = !isReady;
    if (btnQuoteBRF) btnQuoteBRF.disabled = !isReady;
    if (btnBuyFlipUp) btnBuyFlipUp.disabled = !isReady;
    if (btnBuyFlipDown) btnBuyFlipDown.disabled = !isReady;
    if (btnToggleAutoFlip) btnToggleAutoFlip.disabled = !isReady;
    if (btnQuoteFlip) btnQuoteFlip.disabled = !isReady;
    if (btnBuyBeast) btnBuyBeast.disabled = !isReady;
    if (btnToggleAutoBeast) btnToggleAutoBeast.disabled = !isReady;
    if (btnQuoteBeast) btnQuoteBeast.disabled = !isReady;
    if (!isReady) { toggleAutoFlip(false); toggleAutoBeast(false); flipOpen = false; beastOpen = false; flipRender(); beastRender(); }
    hlProSetReady(isReady);
    mrSetReady(isReady);
    if (!isReady) { toggleAutoBRF(false); brfAbortCycle(); }
    if (!isReady) { toggleAutoEO(false); toggleAutoOU(false); toggleAutoPOU(false); toggleAutoPO18(false); toggleAutoRF(false); toggleAutoOUD(false); toggleAutoHG(false); if (isBulkOver2Armed) disarmBulkOver2(); }
}

function disconnectExistingStream() {
    wsManualDisconnect = true;
    wsConnectAttempt += 1;
    wsOtpPending = false;
    wsConnectedAt = 0;
    wsReconnectAttempts = 0;
    if (wsConnectWatchdog) { clearTimeout(wsConnectWatchdog); wsConnectWatchdog = null; }
    if (symbolsRetryTimer) { clearTimeout(symbolsRetryTimer); symbolsRetryTimer = null; }
    stopHeartbeat();
    cancelReconnect();
    openContractIds.clear();
    if (optionsWebSocket) { optionsWebSocket.onclose = null; try { optionsWebSocket.close(); } catch (err) {} optionsWebSocket = null; }
    if (isEdgeRotationActive) stopEdgeRotation("Stopped - stream disconnected.");
    try { updateTradeControlsState(false); } catch (err) { console.error('updateTradeControlsState failed during disconnect:', err); }
    marketPanel.style.display = 'none';
    setButtonLoading(btnToggleStream, false);
    btnToggleStream.disabled = false;
    btnToggleStream.textContent = "Connect Real-Time Stream";
    btnToggleStream.classList.remove('stream-active');
}

// Buffered logger: log calls only push to memory; the DOM is touched once per flush.
// Previously every line appended a node AND read scrollHeight (forced layout), and a
// batch of open contracts logs one line each per tick - that blocked the main thread
// and made the next tick get processed late.
const LOG_MAX_LINES = 400;
let logBuffer = [];
let logFlushTimer = null;

function flushLogBuffer() {
    logFlushTimer = null;
    if (!logBuffer.length) return;
    const frag = document.createDocumentFragment();
    for (const entry of logBuffer) {
        const p = document.createElement('p');
        p.className = entry.className;
        p.textContent = `[${entry.time}] ${entry.message}`;
        frag.appendChild(p);
    }
    logBuffer = [];
    logConsole.appendChild(frag);
    while (logConsole.childElementCount > LOG_MAX_LINES) logConsole.removeChild(logConsole.firstElementChild);
    logConsole.scrollTop = logConsole.scrollHeight;
}

function logToConsole(message, className = "") {
    logBuffer.push({ message, className, time: new Date().toLocaleTimeString() });
    if (logBuffer.length > LOG_MAX_LINES) logBuffer.shift();
    if (logFlushTimer === null) logFlushTimer = setTimeout(flushLogBuffer, 100);
}

function calculateLedgerTotal() {
    let total = 0;
    document.querySelectorAll('#ledger-body .row-profit-loss').forEach(cell => {
        const text = cell.textContent.trim();
        if (!text || text === '--.--') return;
        const numeric = parseFloat(text.replace(/[^0-9.+-]/g, ''));
        if (!isNaN(numeric)) total += numeric;
    });
    return total;
}

const pnlToastContainer = document.getElementById('pnl-toast-container');
function showPnlToast(totalValue) {
    if (!pnlToastContainer) return;
    const isWin = totalValue >= 0;

    const existing = pnlToastContainer.querySelector('.pnl-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = `pnl-toast ${isWin ? 'pnl-toast-win' : 'pnl-toast-loss'}`;
    toast.innerHTML = `
        <div class="pnl-toast-icon">${isWin ? '\u2713' : '\u2715'}</div>
        <div class="pnl-toast-body">
            <div class="pnl-toast-title">${isWin ? 'Total Profit' : 'Total Loss'}</div>
            <div class="pnl-toast-amount">${isWin ? '+' : ''}${totalValue.toFixed(2)}</div>
        </div>
    `;
    pnlToastContainer.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add('pnl-toast-visible'));

    setTimeout(() => {
        toast.classList.remove('pnl-toast-visible');
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

// --- DAILY SESSION TRACKER ---
// A fixed daily profit target split across N sessions. Hitting a session's
// slice locks trading until that session's time window ends, not for a full
// 24 hours. Session 1's start time anchors the daily clock pattern going
// forward, so the schedule repeats at the same times every day.
const SESSION_STORAGE_KEY = 'we_trade_session_v1';
const SESSION_LOCK_BUTTON_IDS = [
    'btn-buy-eo', 'btn-toggle-auto-eo',
    'btn-buy-ou', 'btn-toggle-auto-ou',
    'btn-buy-oud', 'btn-toggle-auto-oud',
    'btn-toggle-auto-pou',
    'btn-toggle-auto-po18',
    'btn-buy-rise-rf', 'btn-buy-fall-rf', 'btn-toggle-auto-rf',
    'btn-buy-brf', 'btn-toggle-auto-brf',
    'btn-buy-bulk-over2',
    'btn-buy-tn', 'btn-toggle-auto-tn',
    'btn-toggle-edge-rotation',
    'btn-buy-flip-up', 'btn-buy-flip-down', 'btn-toggle-auto-flip',
    'btn-buy-beast', 'btn-toggle-auto-beast',
    'btn-buy-magic', 'btn-toggle-auto-magic',
    'btn-buy-hg', 'btn-toggle-auto-hg', 'btn-hg-execute'
];

const sessionDailyTargetInput = document.getElementById('session-daily-target');
const sessionsPerDayInput = document.getElementById('session-count');
const btnStartSession = document.getElementById('btn-start-session');
const btnResetSession = document.getElementById('btn-reset-session');
const sessionStatusBanner = document.getElementById('session-status-banner');
const sessionProgressDisplay = document.getElementById('session-progress-display');
const sessionCurrentLabel = document.getElementById('session-current-label');
const sessionProfitLabel = document.getElementById('session-profit-label');
const sessionTargetLabel = document.getElementById('session-target-label');
const sessionProgressFill = document.getElementById('session-progress-fill');
const sessionTableBody = document.getElementById('session-table-body');
const sessionScheduleNote = document.getElementById('session-schedule-note');

function defaultSessionState() {
    return {
        active: false,
        dailyTarget: 10.00,
        sessionsPerDay: 4,
        anchorTimestamp: null,
        currentGlobalIndex: null,
        sessionProfit: 0,
        lockedUntilTimestamp: null,
        log: {}
    };
}

function loadSessionState() {
    try {
        const raw = localStorage.getItem(SESSION_STORAGE_KEY);
        if (!raw) return defaultSessionState();
        return { ...defaultSessionState(), ...JSON.parse(raw) };
    } catch (e) {
        return defaultSessionState();
    }
}

function saveSessionState() {
    try { localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionState)); } catch (e) { /* ignore */ }
}

let sessionState = loadSessionState();

function sessionIntervalMs() {
    return (24 * 60 * 60 * 1000) / sessionState.sessionsPerDay;
}

function sessionTargetAmount() {
    return sessionState.dailyTarget / sessionState.sessionsPerDay;
}

function computeGlobalIndexForNow() {
    if (sessionState.anchorTimestamp === null) return null;
    return Math.floor((Date.now() - sessionState.anchorTimestamp) / sessionIntervalMs());
}

function sessionWindow(globalIndex) {
    const start = sessionState.anchorTimestamp + globalIndex * sessionIntervalMs();
    return { start, end: start + sessionIntervalMs() };
}

function sessionOfDayLabel(globalIndex) {
    const dayNum = Math.floor(globalIndex / sessionState.sessionsPerDay) + 1;
    const sessionNum = (globalIndex % sessionState.sessionsPerDay) + 1;
    return { dayNum, sessionNum };
}

function isSessionLocked() {
    return sessionState.active && sessionState.lockedUntilTimestamp !== null && Date.now() < sessionState.lockedUntilTimestamp;
}

// --- Combined trading lock ---
// Session Tracker and Challenge Mode can each be running at the same time, and each can lock
// trading independently. A button only unlocks once EVERY active lock has cleared, and we only
// remember its pre-lock disabled state on the first lock that grabs it, so the second lock
// can't accidentally re-enable a button the first lock is still holding shut.
const activeLockReasons = new Set();

function isTradingLocked() {
    return isSessionLocked() || isChallengeLocked() || rgLocked();
}

function tradingLockMessage() {
    if (rgLocked()) return rgLockMessage();
    if (isSessionLocked() && isChallengeLocked()) {
        return `[Locked] Trading is locked \u2014 session locked until ${formatClock(sessionState.lockedUntilTimestamp)}, challenge day locked until ${formatClock(challengeState.lockedUntilTimestamp)}.`;
    }
    if (isChallengeLocked()) {
        return `[Challenge] Trading is locked until ${formatClock(challengeState.lockedUntilTimestamp)} (tomorrow's day opens then).`;
    }
    return "[Session] Trading is locked until the next session opens.";
}

function formatClock(ts) {
    return new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function checkSessionRollover() {
    if (!sessionState.active) return;
    const idx = computeGlobalIndexForNow();
    if (idx === null) return;

    if (sessionState.currentGlobalIndex === null) {
        sessionState.currentGlobalIndex = idx;
        saveSessionState();
        renderSessionUI();
        return;
    }

    if (idx !== sessionState.currentGlobalIndex) {
        sessionState.currentGlobalIndex = idx;
        sessionState.sessionProfit = 0;
        sessionState.lockedUntilTimestamp = null;
        saveSessionState();
        applySessionLockToButtons(false);
        const { dayNum, sessionNum } = sessionOfDayLabel(idx);
        logToConsole(`[Session] Day ${dayNum}, Session ${sessionNum} is now open. Good luck.`, "success-msg");
        renderSessionUI();
    }
}

// Counts ledger rows whose result has not yet been picked up by the settlement watcher.
function countUnsettledLedgerRows() {
    if (!ledgerBody) return 0;
    let n = 0;
    ledgerBody.querySelectorAll('.row-profit-loss').forEach(el => {
        if (el.dataset.challengeCounted !== '1') n++;
    });
    return n;
}

let sessionRecheckTimer = null;

// Decides lock/unlock from the TRUE running P/L, and only once every open trade has settled,
// so a winning leg that settles before its losing partner can't lock the session early.
function evaluateSessionTarget(force) {
    if (!sessionState.active) return;
    const target = sessionTargetAmount();
    const reached = Math.round(sessionState.sessionProfit * 100) >= Math.round(target * 100);
    const locked = isSessionLocked();
    const open = force ? 0 : countUnsettledLedgerRows();

    if (sessionRecheckTimer) { clearTimeout(sessionRecheckTimer); sessionRecheckTimer = null; }

    if (open > 0) {
        if (reached !== locked) {
            logToConsole(`[Session] P/L $${sessionState.sessionProfit.toFixed(2)} \u2014 waiting for ${open} open trade(s) to settle before deciding on the lock.`, "system-msg");
        }
        // Safety net: if a row never reports, decide anyway after 5 seconds.
        sessionRecheckTimer = setTimeout(() => evaluateSessionTarget(true), 5000);
        return;
    }

    if (reached && !locked) {
        lockCurrentSession();
    } else if (!reached && locked) {
        unlockCurrentSession();
    }
}

function unlockCurrentSession() {
    const idx = sessionState.currentGlobalIndex;
    sessionState.lockedUntilTimestamp = null;
    sessionState.log[idx] = { profit: sessionState.sessionProfit, hit: false };
    saveSessionState();
    applySessionLockToButtons(false);
    logToConsole(`[Session] Open trades settled and net P/L is $${sessionState.sessionProfit.toFixed(2)}, below the $${sessionTargetAmount().toFixed(2)} target \u2014 session unlocked. Re-arm your auto mode to continue.`, "success-msg");
    renderSessionUI();
}

function registerSessionProfit(profitValue) {
    if (!sessionState.active) {
        logToConsole(`[Session] Settled amount (${profitValue >= 0 ? '+' : ''}${profitValue.toFixed(2)}) but no session is running \u2014 click "Start Session Tracker" to begin.`, "system-msg");
        return;
    }
    checkSessionRollover();

    sessionState.sessionProfit += profitValue;
    const idx = sessionState.currentGlobalIndex;
    sessionState.log[idx] = { profit: sessionState.sessionProfit, hit: isSessionLocked() };

    const target = sessionTargetAmount();
    logToConsole(`[Session] Session P/L now $${sessionState.sessionProfit.toFixed(2)} of $${target.toFixed(2)} target.`, "system-msg");

    saveSessionState();
    renderSessionUI();
    evaluateSessionTarget(false);
}

function lockCurrentSession() {
    const idx = sessionState.currentGlobalIndex;
    sessionState.log[idx] = { profit: sessionState.sessionProfit, hit: true };
    const { end } = sessionWindow(idx);
    sessionState.lockedUntilTimestamp = end;
    saveSessionState();

    haltAllAutoModes();
    applySessionLockToButtons(true);

    const { dayNum, sessionNum } = sessionOfDayLabel(idx);
    logToConsole(`[Session] Day ${dayNum} Session ${sessionNum} target of $${sessionTargetAmount().toFixed(2)} reached \u2014 locked until ${formatClock(end)}.`, "success-msg");
    renderSessionUI();
}

function applyTradingLock(reason, locked) {
    if (locked) activeLockReasons.add(reason); else activeLockReasons.delete(reason);
    const shouldLock = activeLockReasons.size > 0;

    SESSION_LOCK_BUTTON_IDS.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        if (shouldLock) {
            if (el.dataset.preLockDisabled === undefined) {
                el.dataset.preLockDisabled = el.disabled ? "1" : "0";
            }
            el.disabled = true;
            el.classList.add('challenge-locked-btn');
        } else {
            el.classList.remove('challenge-locked-btn');
            if (el.dataset.preLockDisabled === "0") el.disabled = false;
            delete el.dataset.preLockDisabled;
        }
    });
}
// Old name kept as an alias so the Session Tracker's existing calls need no changes.
function applySessionLockToButtons(locked) { applyTradingLock('session', locked); }

function startSessionTracker() {
    const target = parseFloat(sessionDailyTargetInput.value) || 10;
    const count = parseInt(sessionsPerDayInput.value, 10) || 4;
    const now = Date.now();

    sessionState = {
        active: true,
        dailyTarget: target,
        sessionsPerDay: count,
        anchorTimestamp: now,
        currentGlobalIndex: 0,
        sessionProfit: 0,
        lockedUntilTimestamp: null,
        log: {}
    };
    saveSessionState();

    sessionDailyTargetInput.disabled = true;
    sessionsPerDayInput.disabled = true;
    btnStartSession.disabled = true;

    const intervalHrs = (sessionIntervalMs() / 3600000).toFixed(1);
    logToConsole(`[Session] Started: $${target.toFixed(2)}/day target across ${count} sessions ($${(target / count).toFixed(2)} each, ~${intervalHrs}h apart, anchored to now).`, "success-msg");
    renderSessionUI();
}

function resetSessionTracker() {
    if (!confirm("Reset the session tracker? Your schedule and progress will be cleared.")) return;
    sessionState = defaultSessionState();
    saveSessionState();

    sessionDailyTargetInput.disabled = false;
    sessionsPerDayInput.disabled = false;
    btnStartSession.disabled = false;
    applySessionLockToButtons(false);

    logToConsole("[Session] Reset. Set your targets and start again whenever you're ready.", "system-msg");
    renderSessionUI();
}

function renderSessionUI() {
    if (!sessionTableBody) return;

    if (!sessionState.active) {
        if (sessionStatusBanner) sessionStatusBanner.style.display = 'none';
        if (sessionProgressDisplay) sessionProgressDisplay.style.display = 'none';
        sessionTableBody.innerHTML = '';
        if (sessionScheduleNote) sessionScheduleNote.textContent = '';
        return;
    }

    sessionDailyTargetInput.value = sessionState.dailyTarget.toFixed(2);
    sessionsPerDayInput.value = sessionState.sessionsPerDay;
    sessionDailyTargetInput.disabled = true;
    sessionsPerDayInput.disabled = true;
    btnStartSession.disabled = true;

    const idx = sessionState.currentGlobalIndex ?? 0;
    const { dayNum, sessionNum } = sessionOfDayLabel(idx);
    const target = sessionTargetAmount();

    sessionStatusBanner.style.display = 'flex';
    sessionProgressDisplay.style.display = 'flex';

    sessionCurrentLabel.textContent = `Day ${dayNum} \u00b7 Session ${sessionNum} of ${sessionState.sessionsPerDay}`;
    sessionProfitLabel.textContent = sessionState.sessionProfit.toFixed(2);
    sessionTargetLabel.textContent = target.toFixed(2);
    const pct = Math.max(0, Math.min(100, (sessionState.sessionProfit / target) * 100));
    if (sessionProgressFill) sessionProgressFill.style.width = `${pct}%`;

    if (isSessionLocked()) {
        const nextSessionNum = sessionNum < sessionState.sessionsPerDay ? sessionNum + 1 : 1;
        sessionStatusBanner.className = 'challenge-banner locked';
        sessionStatusBanner.textContent = `\uD83D\uDD12 Session ${sessionNum} target hit \u2014 locked until ${formatClock(sessionState.lockedUntilTimestamp)} (Session ${nextSessionNum} opens then).`;
    } else {
        sessionStatusBanner.className = 'challenge-banner active';
        sessionStatusBanner.textContent = `Session ${sessionNum} in progress \u2014 target is $${target.toFixed(2)}.`;
    }

    const dayStartIndex = (dayNum - 1) * sessionState.sessionsPerDay;
    sessionTableBody.innerHTML = '';
    const scheduleTimes = [];
    for (let i = 0; i < sessionState.sessionsPerDay; i++) {
        const globalIdx = dayStartIndex + i;
        const { start, end } = sessionWindow(globalIdx);
        scheduleTimes.push(formatClock(start));
        const entry = sessionState.log[globalIdx];
        const isCurrent = globalIdx === idx;
        const isPast = end <= Date.now();

        const tr = document.createElement('tr');
        if (entry && entry.hit) tr.classList.add('day-complete');
        if (isCurrent) tr.classList.add('day-current');
        if (!isCurrent && !isPast) tr.classList.add('day-locked-future');

        let statusHtml;
        if (entry && entry.hit) {
            statusHtml = `<span class="challenge-check">\u2714</span>`;
        } else if (isPast) {
            statusHtml = `<span class="challenge-check pending">\u2715 missed</span>`;
        } else if (isCurrent) {
            statusHtml = `<span class="challenge-check pending">\u25cf live</span>`;
        } else {
            statusHtml = `<span class="challenge-check pending">\u2014</span>`;
        }

        tr.innerHTML = `
            <td>${i + 1}</td>
            <td>${formatClock(start)} - ${formatClock(end)}</td>
            <td>$${target.toFixed(2)}</td>
            <td>$${entry ? entry.profit.toFixed(2) : '0.00'}</td>
            <td style="text-align:center;">${statusHtml}</td>
        `;
        sessionTableBody.appendChild(tr);
    }

    if (sessionScheduleNote) {
        sessionScheduleNote.textContent = `Your daily schedule (set by when you first started): ${scheduleTimes.join(' \u00b7 ')}`;
    }
}


// --- CHALLENGE MODE (day-by-day compounding plan) ---
// Same idea as a fixed $2 -> 30%/day plan, but every number is adjustable: starting capital,
// the daily growth percentage, and how many days. One "day" is a single 24-hour window
// anchored to when you hit Start (like the Session Tracker's schedule, but 1 slot per day).
// Each day's target is a PERCENTAGE of that day's actual starting capital, and the next day's
// starting capital is whatever you actually ended the previous day with (not the idealized
// target) - so a day that undershoots or overshoots its target still compounds correctly.
const CHALLENGE_STORAGE_KEY = 'we_trade_challenge_v1';
const CHALLENGE_DAY_MS = 24 * 60 * 60 * 1000;

const challengeStartingCapitalInput = document.getElementById('challenge-starting-capital');
const challengeDailyPctInput = document.getElementById('challenge-daily-pct');
const challengeDaysInput = document.getElementById('challenge-days');
const btnStartChallenge = document.getElementById('btn-start-challenge');
const btnResetChallenge = document.getElementById('btn-reset-challenge');
const challengeStatusBanner = document.getElementById('challenge-status-banner');
const challengeProgressDisplay = document.getElementById('challenge-progress-display');
const challengeCurrentLabel = document.getElementById('challenge-current-label');
const challengeProfitLabel = document.getElementById('challenge-profit-label');
const challengeTargetLabel = document.getElementById('challenge-target-label');
const challengeProgressFill = document.getElementById('challenge-progress-fill');
const challengeTableBody = document.getElementById('challenge-table-body');
const btnToggleChallengeTable = document.getElementById('btn-toggle-challenge-table');

function defaultChallengeState() {
    return {
        active: false,
        startingCapital: 2.00,
        dailyGrowthPct: 30,
        totalDays: 30,
        anchorTimestamp: null,
        currentDayIndex: null,   // 0-based
        dayStartCapital: null,   // this day's actual starting capital
        dayProfit: 0,            // this day's actual settled P/L so far
        lockedUntilTimestamp: null,
        completed: false,
        log: {}                  // dayIndex -> { startCapital, target, profit, endCapital, hit }
    };
}

function loadChallengeState() {
    try {
        const raw = localStorage.getItem(CHALLENGE_STORAGE_KEY);
        if (!raw) return defaultChallengeState();
        return { ...defaultChallengeState(), ...JSON.parse(raw) };
    } catch (e) {
        return defaultChallengeState();
    }
}

function saveChallengeState() {
    try { localStorage.setItem(CHALLENGE_STORAGE_KEY, JSON.stringify(challengeState)); } catch (e) { /* ignore */ }
}

let challengeState = loadChallengeState();
let challengeTableExpanded = false; // collapsed by default: shows just the current (or final) day

function challengeDayTargetAmount() {
    return challengeState.dayStartCapital * (challengeState.dailyGrowthPct / 100);
}

function computeChallengeDayIndexForNow() {
    if (challengeState.anchorTimestamp === null) return null;
    return Math.floor((Date.now() - challengeState.anchorTimestamp) / CHALLENGE_DAY_MS);
}

function challengeDayWindow(dayIndex) {
    const start = challengeState.anchorTimestamp + dayIndex * CHALLENGE_DAY_MS;
    return { start, end: start + CHALLENGE_DAY_MS };
}

function isChallengeLocked() {
    return challengeState.active && !challengeState.completed &&
        challengeState.lockedUntilTimestamp !== null && Date.now() < challengeState.lockedUntilTimestamp;
}

function checkChallengeRollover() {
    if (!challengeState.active || challengeState.completed) return;
    const idx = computeChallengeDayIndexForNow();
    if (idx === null || idx === challengeState.currentDayIndex) return;

    if (idx >= challengeState.totalDays) {
        // Challenge window has fully elapsed - stop advancing, leave the schedule as a final report.
        challengeState.completed = true;
        applyTradingLock('challenge', false);
        saveChallengeState();
        logToConsole(`[Challenge] The ${challengeState.totalDays}-day window has ended. Start a new challenge whenever you're ready.`, "system-msg");
        renderChallengeUI();
        return;
    }

    // Roll forward one day at a time so every day in between gets a log entry, even ones with
    // no trades (start capital just carries over unchanged on an untraded day).
    while (challengeState.currentDayIndex < idx) {
        const finishedIdx = challengeState.currentDayIndex;
        const finishedStart = challengeState.dayStartCapital;
        const finishedEnd = finishedStart + challengeState.dayProfit;
        challengeState.log[finishedIdx] = {
            startCapital: finishedStart,
            target: challengeDayTargetAmount(),
            profit: challengeState.dayProfit,
            endCapital: finishedEnd,
            hit: !!(challengeState.log[finishedIdx] && challengeState.log[finishedIdx].hit)
        };
        challengeState.currentDayIndex++;
        challengeState.dayStartCapital = finishedEnd;  // compound on what actually happened
        challengeState.dayProfit = 0;
    }
    challengeState.lockedUntilTimestamp = null;
    applyTradingLock('challenge', false);
    saveChallengeState();
    logToConsole(`[Challenge] Day ${challengeState.currentDayIndex + 1} of ${challengeState.totalDays} is now open. Starting capital: $${challengeState.dayStartCapital.toFixed(2)}.`, "success-msg");
    renderChallengeUI();
}

let challengeRecheckTimer = null;

function evaluateChallengeTarget(force) {
    if (!challengeState.active) return;
    const target = challengeDayTargetAmount();
    const reached = Math.round(challengeState.dayProfit * 100) >= Math.round(target * 100);
    const locked = challengeState.lockedUntilTimestamp !== null && Date.now() < challengeState.lockedUntilTimestamp;
    const open = force ? 0 : countUnsettledLedgerRows();

    if (challengeRecheckTimer) { clearTimeout(challengeRecheckTimer); challengeRecheckTimer = null; }

    if (open > 0) {
        challengeRecheckTimer = setTimeout(() => evaluateChallengeTarget(true), 5000);
        return;
    }

    if (reached && !locked) {
        lockCurrentChallengeDay();
    } else if (!reached && locked) {
        const idx = challengeState.currentDayIndex;
        challengeState.lockedUntilTimestamp = null;
        challengeState.completed = false;
        challengeState.log[idx] = {
            startCapital: challengeState.dayStartCapital,
            target,
            profit: challengeState.dayProfit,
            endCapital: challengeState.dayStartCapital + challengeState.dayProfit,
            hit: false
        };
        saveChallengeState();
        applyTradingLock('challenge', false);
        logToConsole(`[Challenge] Open trades settled and Day ${idx + 1} P/L is $${challengeState.dayProfit.toFixed(2)}, below the $${target.toFixed(2)} target \u2014 day unlocked. Re-arm your auto mode to continue.`, "success-msg");
        renderChallengeUI();
    }
}

function registerChallengeProfit(profitValue) {
    checkChallengeRollover();
    if (!challengeState.active) return;
    if (challengeState.completed && !isChallengeLocked()) return;

    challengeState.dayProfit += profitValue;
    const idx = challengeState.currentDayIndex;
    const target = challengeDayTargetAmount();
    challengeState.log[idx] = {
        startCapital: challengeState.dayStartCapital,
        target,
        profit: challengeState.dayProfit,
        endCapital: challengeState.dayStartCapital + challengeState.dayProfit,
        hit: isChallengeLocked()
    };

    logToConsole(`[Challenge] Day ${idx + 1} P/L now $${challengeState.dayProfit.toFixed(2)} of $${target.toFixed(2)} target.`, "system-msg");

    saveChallengeState();
    renderChallengeUI();
    evaluateChallengeTarget(false);
}

function lockCurrentChallengeDay() {
    const idx = challengeState.currentDayIndex;
    const target = challengeDayTargetAmount();
    challengeState.log[idx] = {
        startCapital: challengeState.dayStartCapital,
        target,
        profit: challengeState.dayProfit,
        endCapital: challengeState.dayStartCapital + challengeState.dayProfit,
        hit: true
    };
    const { end } = challengeDayWindow(idx);
    challengeState.lockedUntilTimestamp = end;
    saveChallengeState();

    haltAllAutoModes();
    applyTradingLock('challenge', true);

    const isLastDay = idx + 1 >= challengeState.totalDays;
    if (isLastDay) {
        challengeState.completed = true;
        saveChallengeState();
        logToConsole(`[Challenge] \uD83C\uDFC1 Day ${idx + 1} target hit \u2014 that's all ${challengeState.totalDays} days! Final balance: $${challengeState.log[idx].endCapital.toFixed(2)}.`, "success-msg");
    } else {
        logToConsole(`[Challenge] Day ${idx + 1} target of $${target.toFixed(2)} reached \u2014 locked until ${formatClock(end)} (Day ${idx + 2} opens then).`, "success-msg");
    }
    renderChallengeUI();
}

function startChallenge() {
    const startingCapital = parseFloat(challengeStartingCapitalInput.value) || 2.00;
    const dailyPct = parseFloat(challengeDailyPctInput.value) || 30;
    const totalDays = parseInt(challengeDaysInput.value, 10) || 30;
    const now = Date.now();

    challengeState = {
        active: true,
        startingCapital,
        dailyGrowthPct: dailyPct,
        totalDays,
        anchorTimestamp: now,
        currentDayIndex: 0,
        dayStartCapital: startingCapital,
        dayProfit: 0,
        lockedUntilTimestamp: null,
        completed: false,
        log: {}
    };
    saveChallengeState();

    challengeStartingCapitalInput.disabled = true;
    challengeDailyPctInput.disabled = true;
    challengeDaysInput.disabled = true;
    btnStartChallenge.disabled = true;

    logToConsole(`[Challenge] Started: $${startingCapital.toFixed(2)} starting capital, ${dailyPct}%/day, ${totalDays} days. Day 1 opens now.`, "success-msg");
    renderChallengeUI();
}

function resetChallenge() {
    if (!confirm("Reset Challenge Mode? Your schedule and progress will be cleared.")) return;
    challengeState = defaultChallengeState();
    saveChallengeState();

    challengeStartingCapitalInput.disabled = false;
    challengeDailyPctInput.disabled = false;
    challengeDaysInput.disabled = false;
    btnStartChallenge.disabled = false;
    applyTradingLock('challenge', false);

    logToConsole("[Challenge] Reset. Set your starting capital and targets and start again whenever you're ready.", "system-msg");
    renderChallengeUI();
}

function renderChallengeUI() {
    if (!challengeTableBody) return;

    if (!challengeState.active) {
        if (challengeStatusBanner) challengeStatusBanner.style.display = 'none';
        if (challengeProgressDisplay) challengeProgressDisplay.style.display = 'none';
        if (btnToggleChallengeTable) btnToggleChallengeTable.style.display = 'none';
        challengeTableBody.innerHTML = '';
        return;
    }

    challengeStartingCapitalInput.value = challengeState.startingCapital.toFixed(2);
    challengeDailyPctInput.value = challengeState.dailyGrowthPct;
    challengeDaysInput.value = challengeState.totalDays;
    challengeStartingCapitalInput.disabled = true;
    challengeDailyPctInput.disabled = true;
    challengeDaysInput.disabled = true;
    btnStartChallenge.disabled = true;

    const idx = challengeState.currentDayIndex ?? 0;
    const target = challengeState.completed ? 0 : challengeDayTargetAmount();

    challengeStatusBanner.style.display = 'flex';

    if (btnToggleChallengeTable) {
        btnToggleChallengeTable.style.display = 'inline-block';
        btnToggleChallengeTable.textContent = challengeTableExpanded ? "Hide (Show Current Day Only)" : "View All Days";
    }

    if (challengeState.completed) {
        challengeProgressDisplay.style.display = 'none';
        const lastEntry = challengeState.log[challengeState.totalDays - 1];
        challengeStatusBanner.className = 'challenge-banner active';
        challengeStatusBanner.textContent = lastEntry && lastEntry.hit
            ? `\uD83C\uDFC1 Challenge complete! Final balance: $${lastEntry.endCapital.toFixed(2)} after ${challengeState.totalDays} days.`
            : `Challenge window ended after ${challengeState.totalDays} days. Reset to start a new one.`;
        challengeTableBody.innerHTML = '';
        if (challengeTableExpanded) {
            for (let i = 0; i < challengeState.totalDays; i++) {
                challengeTableBody.appendChild(buildChallengeRow(i, -1));
            }
        } else {
            challengeTableBody.appendChild(buildChallengeRow(challengeState.totalDays - 1, -1));
        }
        return;
    }

    challengeProgressDisplay.style.display = 'flex';
    challengeCurrentLabel.textContent = `Day ${idx + 1} of ${challengeState.totalDays}`;
    challengeProfitLabel.textContent = challengeState.dayProfit.toFixed(2);
    challengeTargetLabel.textContent = target.toFixed(2);
    const pct = Math.max(0, Math.min(100, (challengeState.dayProfit / target) * 100));
    if (challengeProgressFill) challengeProgressFill.style.width = `${pct}%`;

    if (isChallengeLocked()) {
        challengeStatusBanner.className = 'challenge-banner locked';
        challengeStatusBanner.textContent = `\uD83D\uDD12 Day ${idx + 1} target hit \u2014 locked until ${formatClock(challengeState.lockedUntilTimestamp)} (Day ${idx + 2} opens then).`;
    } else {
        challengeStatusBanner.className = 'challenge-banner active';
        challengeStatusBanner.textContent = `Day ${idx + 1} in progress \u2014 starting capital $${challengeState.dayStartCapital.toFixed(2)}, target $${target.toFixed(2)}.`;
    }

    challengeTableBody.innerHTML = '';
    if (challengeTableExpanded) {
        for (let i = 0; i < challengeState.totalDays; i++) {
            challengeTableBody.appendChild(buildChallengeRow(i, idx));
        }
    } else {
        challengeTableBody.appendChild(buildChallengeRow(idx, idx));
    }
}

function buildChallengeRow(i, currentIdx) {
    const entry = challengeState.log[i];
    const isCurrent = i === currentIdx;
    const isPast = i < currentIdx;
    const isFuture = i > currentIdx;

    // A day with no log entry yet (future, or the challenge ended before reaching it) is shown
    // at its PROJECTED figures (as-if the daily % is hit every day), same as the PDF's table,
    // so the whole schedule is visible up front even before you've traded it.
    let startCap, targetAmt, endCap;
    if (entry) {
        startCap = entry.startCapital; targetAmt = entry.target; endCap = entry.endCapital;
    } else {
        let projStart = challengeState.startingCapital;
        for (let d = 0; d < i; d++) {
            const priorEntry = challengeState.log[d];
            projStart = priorEntry ? priorEntry.endCapital : projStart * (1 + challengeState.dailyGrowthPct / 100);
        }
        startCap = projStart;
        targetAmt = projStart * (challengeState.dailyGrowthPct / 100);
        endCap = projStart + targetAmt;
    }

    const tr = document.createElement('tr');
    if (entry && entry.hit) tr.classList.add('day-complete');
    if (isCurrent) tr.classList.add('day-current');
    if (isFuture) tr.classList.add('day-locked-future');

    let statusHtml;
    if (entry && entry.hit) {
        statusHtml = `<span class="challenge-check">\u2714</span>`;
    } else if (isPast) {
        statusHtml = `<span class="challenge-check pending">\u2715 missed</span>`;
    } else if (isCurrent) {
        statusHtml = `<span class="challenge-check pending">\u25cf live</span>`;
    } else {
        statusHtml = `<span class="challenge-check pending">projected</span>`;
    }

    tr.innerHTML = `
        <td>${i + 1}</td>
        <td>$${startCap.toFixed(2)}</td>
        <td>$${targetAmt.toFixed(2)}</td>
        <td>${entry ? '$' + entry.profit.toFixed(2) : '\u2014'}</td>
        <td>${entry ? '$' + endCap.toFixed(2) : '$' + endCap.toFixed(2) + ' (proj.)'}</td>
        <td style="text-align:center;">${statusHtml}</td>
    `;
    return tr;
}

if (btnStartChallenge) btnStartChallenge.addEventListener('click', startChallenge);
if (btnResetChallenge) btnResetChallenge.addEventListener('click', resetChallenge);
if (btnToggleChallengeTable) btnToggleChallengeTable.addEventListener('click', () => {
    challengeTableExpanded = !challengeTableExpanded;
    renderChallengeUI();
});

checkChallengeRollover();
if (challengeState.active) applyTradingLock('challenge', isChallengeLocked());
renderChallengeUI();
setInterval(() => { checkChallengeRollover(); renderChallengeUI(); }, 30 * 1000);

// --- LEDGER-DRIVEN SETTLEMENT WATCHER ---
function extractProfitFromLedgerCell(cellEl) {
    if (!cellEl) return null;
    const match = (cellEl.textContent || '').match(/[-+]?\d*\.?\d+/);
    if (!match) return null;
    const value = parseFloat(match[0]);
    return isNaN(value) ? null : value;
}

// Feeds one settled amount to every tracker that is currently running (Session Tracker,
// Challenge Mode, both, or neither). Each tracker keeps its own independent bookkeeping.
function registerTrackedProfit(profitValue) {
    let handled = false;
    if (sessionState.active) { registerSessionProfit(profitValue); handled = true; }
    if (challengeState.active && (!challengeState.completed || isChallengeLocked())) { registerChallengeProfit(profitValue); handled = true; }
    if (!handled) {
        logToConsole(`[Tracker] Settled amount (${profitValue >= 0 ? '+' : ''}${profitValue.toFixed(2)}) but no tracker is running \u2014 start the Session Tracker or Challenge Mode to track it.`, "system-msg");
    }
}

const challengeBatchExpectedCounts = {};
const challengeBatchAccumulators = {};

function handleLedgerMutations(mutationsList) {
    mutationsList.forEach(mutation => {
        if (mutation.type !== 'attributes' || mutation.attributeName !== 'class') return;
        const cell = mutation.target;
        if (!cell.classList || !(cell.classList.contains('text-win') || cell.classList.contains('text-loss'))) return;
        if (cell.dataset.challengeCounted === '1') return;

        const profitValue = extractProfitFromLedgerCell(cell);
        cell.dataset.challengeCounted = '1';
        if (profitValue === null) {
            logToConsole("[Session] Ledger row settled but its P/L couldn't be read \u2014 not counted.", "error-msg");
            return;
        }

        const row = cell.closest ? cell.closest('tr') : null;
        const batchKey = row ? row.dataset.batchKey : null;

        if (!batchKey) {
            registerTrackedProfit(profitValue);
            return;
        }

        const expected = challengeBatchExpectedCounts[batchKey] || 1;
        const acc = challengeBatchAccumulators[batchKey] || { settled: 0, profitSum: 0 };
        acc.settled += 1;
        acc.profitSum += profitValue;
        challengeBatchAccumulators[batchKey] = acc;

        if (acc.settled >= expected) {
            delete challengeBatchAccumulators[batchKey];
            delete challengeBatchExpectedCounts[batchKey];
            logToConsole(`[Session] Batch ${batchKey} fully settled (${expected} leg${expected > 1 ? 's' : ''}), net $${acc.profitSum.toFixed(2)}.`, "system-msg");
            registerTrackedProfit(acc.profitSum);
        }
    });
}

let sessionLedgerObserver = null;
function initSessionLedgerObserver() {
    if (!ledgerBody || sessionLedgerObserver) return;
    sessionLedgerObserver = new MutationObserver(handleLedgerMutations);
    sessionLedgerObserver.observe(ledgerBody, {
        subtree: true,
        attributes: true,
        attributeFilter: ['class']
    });
    logToConsole("[Session] Now watching the Live Bulk Strategy Ledger for settled trades.", "system-msg");
}

if (btnStartSession) btnStartSession.addEventListener('click', startSessionTracker);
if (btnResetSession) btnResetSession.addEventListener('click', resetSessionTracker);

checkSessionRollover();
if (sessionState.active) applySessionLockToButtons(isSessionLocked());
renderSessionUI();
initSessionLedgerObserver();
setInterval(() => { checkSessionRollover(); renderSessionUI(); }, 30 * 1000);


(function initQuickNavScrollspy() {
    const navLinks = document.querySelectorAll('.quick-nav-link');
    if (!navLinks.length) return;

    const targets = Array.from(navLinks)
        .map(link => document.querySelector(link.getAttribute('href')))
        .filter(Boolean);

    if (!targets.length || !('IntersectionObserver' in window)) return;

    const linkFor = (id) => document.querySelector(`.quick-nav-link[href="#${id}"]`);

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            const link = linkFor(entry.target.id);
            if (!link) return;
            if (entry.isIntersecting) {
                navLinks.forEach(l => l.classList.remove('active'));
                link.classList.add('active');
            }
        });
    }, { rootMargin: '-45% 0px -50% 0px' });

    targets.forEach(t => observer.observe(t));
})();


// =====================================================================
// HEDGING TOOL - Over + Under bought together (default Over 5 / Under 4)
// One leg wins whenever the last digit lands outside the gap between the two
// barriers; both legs lose when it lands inside the gap (4 or 5 by default).
// =====================================================================
const btnBuyHG = document.getElementById('btn-buy-hg');
const btnToggleAutoHG = document.getElementById('btn-toggle-auto-hg');
const btnResetHG = document.getElementById('btn-reset-hg');
const hgOverInput = document.getElementById('hg-over-digit');
const hgUnderInput = document.getElementById('hg-under-digit');
const hgStakeInput = document.getElementById('hg-stake');
const hgDurationInput = document.getElementById('hg-duration');
const hgPairsInput = document.getElementById('hg-pairs');
const hgMaxRunsInput = document.getElementById('hg-max-runs');
const hgSignalCheckbox = document.getElementById('hg-signal-trigger');
const hgDigitHistoryDisplay = document.getElementById('hg-digit-history');
const hgSignalStatusDisplay = document.getElementById('hg-signal-status');
const hgRunCountDisplay = document.getElementById('hg-run-count');
const hgWinCountDisplay = document.getElementById('hg-win-count');
const hgLossCountDisplay = document.getElementById('hg-loss-count');
const hgNetPlDisplay = document.getElementById('hg-net-pl');

let isAutoTradingHG = false;
let hgCooldown = false;
let hgCooldownTimer = null;
let hgRunsFired = 0;
let hgWinRuns = 0;
let hgLossRuns = 0;
let hgNetPL = 0;
const hgContractToRun = {};   // contract_id -> run id
const hgRunState = {};        // run id -> { open, profit, legs }

function getHedgeDigits() {
    const over = parseInt(hgOverInput.value, 10);
    const under = parseInt(hgUnderInput.value, 10);
    if (isNaN(over) || over < 0 || over > 8) return { error: "Over digit must be between 0 and 8." };
    if (isNaN(under) || under < 1 || under > 9) return { error: "Under digit must be between 1 and 9." };
    if (over < under - 1) return { error: "Over digit must be at least Under digit minus 1, otherwise the two legs overlap." };
    return { over, under };
}

// The "gap" is every digit that loses BOTH legs (Over 5 loses on 0-5, Under 4 loses on 4-9, so 4 and 5).
function hedgeGapDigits(over, under) {
    const gap = [];
    for (let d = 0; d <= 9; d++) {
        if (d <= over && d >= under) gap.push(d);
    }
    return gap;
}

function hedgeSignalActive() {
    const digits = getHedgeDigits();
    if (digits.error || recentDigitHistoryHG.length < 3) return false;
    const gap = hedgeGapDigits(digits.over, digits.under);
    if (!gap.length) return false;
    return recentDigitHistoryHG.every(d => gap.includes(d));
}

function updateHedgeSignalUI() {
    if (typeof sbOnTick === 'function') sbOnTick();
    if (typeof hvOnTick === 'function') hvOnTick();
    if (typeof hcOnTick === 'function') hcOnTick();
    if (hgTickQueue) { const f = hgTickQueue; hgTickQueue = null; clearTimeout(hgTickQueueTimer); f(); }
    hgTickCountdown();
    if (typeof rfTickCountdown === 'function') rfTickCountdown();
    if (hgMarketPrice) hgMarketPrice.textContent = liveTickValue.textContent;
    if (hgMarketLabel && marketDropdown.selectedOptions[0]) hgMarketLabel.value = marketDropdown.selectedOptions[0].text;
    if (hgDigitHistoryDisplay) {
        hgDigitHistoryDisplay.textContent = recentDigitHistoryHG.length
            ? recentDigitHistoryHG.join(' ')
            : '-- -- --';
    }
    if (hgSignalStatusDisplay) {
        const active = hedgeSignalActive();
        hgSignalStatusDisplay.textContent = active ? 'STRONG SIGNAL' : 'Waiting';
        hgSignalStatusDisplay.className = active ? 'success-msg' : 'system-msg';
    }
}

function updateHedgeStatsUI() {
    if (hgRunCountDisplay) hgRunCountDisplay.textContent = hgRunsFired;
    if (hgWinCountDisplay) hgWinCountDisplay.textContent = hgWinRuns;
    if (hgLossCountDisplay) hgLossCountDisplay.textContent = hgLossRuns;
    if (hgNetPlDisplay) {
        hgNetPlDisplay.textContent = `${hgNetPL >= 0 ? '+' : ''}${hgNetPL.toFixed(2)}`;
        hgNetPlDisplay.style.color = hgNetPL >= 0 ? 'var(--accent-green)' : 'var(--accent-red)';
    }
}

function releaseHedgeCooldown() {
    hgCooldown = false;
    if (hgCooldownTimer) { clearTimeout(hgCooldownTimer); hgCooldownTimer = null; }
}

function executeHedgePair(sourceLabel) {
    if (isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        return false;
    }
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) {
        logToConsole("Error: Real-time stream must be connected before running trades.", "error-msg");
        return false;
    }
    const digits = getHedgeDigits();
    if (digits.error) {
        logToConsole(`[Hedge] ${digits.error}`, "error-msg");
        return false;
    }
    const stake = parseFloat(hgStakeInput.value);
    const duration = parseInt(hgDurationInput.value, 10);
    const pairs = Math.max(1, parseInt(hgPairsInput.value, 10) || 1);
    if (!(stake > 0) || !(duration >= 1)) {
        logToConsole("[Hedge] Enter a valid stake and duration.", "error-msg");
        return false;
    }

    const symbol = marketDropdown.value;
    const currency = currencyText.textContent || "USD";
    const runToken = "HEDGE_" + Date.now();
    const mStake = parseFloat(document.getElementById('hg-matches-stake').value);
    const coverDigits = (document.getElementById('hg-matches-cover').checked && mStake > 0) ? hedgeGapDigits(digits.over, digits.under) : [];
    const totalLegs = pairs * 2 + coverDigits.length;
    challengeBatchExpectedCounts[runToken] = totalLegs;
    batchSyncExpected[runToken] = totalLegs;
    hgRunState[runToken] = { open: totalLegs, profit: 0, legs: totalLegs };

    const buildPayload = (contractType, barrier, amt = stake) => JSON.stringify({
        "buy": 1,
        "price": amt,
        "subscribe": 1,
        "parameters": {
            "amount": amt,
            "basis": "stake",
            "contract_type": contractType,
            "currency": currency,
            "duration": duration,
            "duration_unit": "t",
            "underlying_symbol": symbol,
            "barrier": String(barrier)
        },
        "passthrough": { "bulkRunId": runToken }
    });
    const overPayload = buildPayload("DIGITOVER", digits.over);
    const underPayload = buildPayload("DIGITUNDER", digits.under);

    for (let i = 0; i < pairs; i++) {
        optionsWebSocket.send(overPayload);
        optionsWebSocket.send(underPayload);
    }
    coverDigits.forEach(d => optionsWebSocket.send(buildPayload("DIGITMATCH", d, mStake)));

    hgRunsFired += 1;
    hgCooldown = true;
    updateHedgeStatsUI();
    // Safety net: if a receipt/settlement never arrives, don't stay frozen forever.
    if (hgCooldownTimer) clearTimeout(hgCooldownTimer);
    hgCooldownTimer = setTimeout(() => { hgCooldown = false; hgCooldownTimer = null; }, (duration * 2000) + 8000);

    logToConsole(`[Hedge] ${sourceLabel}: fired ${pairs} pair(s) - Over ${digits.over} + Under ${digits.under} (${pairs * 2} contracts, ${(stake * pairs * 2).toFixed(2)} ${currency} total stake). Both lose on ${hedgeGapDigits(digits.over, digits.under).join(' / ')}.`, "success-msg");
    return true;
}

function handleHedgeTick() {
    if (!isAutoTradingHG || hgCooldown) return;

    const maxRuns = parseInt(hgMaxRunsInput.value, 10) || 10;
    if (hgRunsFired >= maxRuns) {
        logToConsole(`[Hedge] Max runs reached (${hgRunsFired}/${maxRuns}). Stopping auto mode.`, "system-msg");
        toggleAutoHG(false);
        return;
    }

    if (hgSignalCheckbox && hgSignalCheckbox.checked && !hedgeSignalActive()) return;

    const fired = executeHedgePair(hgSignalCheckbox && hgSignalCheckbox.checked ? "Signal matched" : "Auto entry");
    if (fired) recentDigitHistoryHG = []; // require a fresh 3-digit signal for the next entry
}

function handleHedgeContractSettled(contract) {
    const runId = hgContractToRun[contract.contract_id];
    const pick = k => contract[k] != null ? `${k}=${contract[k]}` : null;
    logToConsole(`[Hedge] Leg #${contract.contract_id} details: ${['contract_type', 'selected_tick', 'tick_count', 'entry_spot', 'exit_spot', 'entry_tick_time', 'exit_tick_time', 'date_start', 'date_expiry', 'sell_time', 'status'].map(pick).filter(Boolean).join(', ')}`, "system-msg");
    delete hgContractToRun[contract.contract_id];
    const run = hgRunState[runId];
    if (!run) return;

    const profit = parseFloat(contract.profit);
    run.profit += isNaN(profit) ? 0 : profit;
    run.open -= 1;
    if (run.open > 0) return;

    delete hgRunState[runId];
    hgFinishCountdown(runId);
    hgNetPL += run.profit;
    if (run.profit > 0) hgWinRuns += 1;
    else if (run.profit < 0) hgLossRuns += 1;
    updateHedgeStatsUI();
    releaseHedgeCooldown();
    logToConsole(`[Hedge] Run settled: net ${run.profit >= 0 ? '+' : ''}${run.profit.toFixed(2)} ${contract.currency || 'USD'} (${run.profit > 0 ? 'one side won' : run.profit < 0 ? 'both legs lost / net loss' : 'break-even'}).`, run.profit >= 0 ? "success-msg" : "error-msg");
}

function toggleAutoHG(state) {
    if (state && isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        return;
    }
    if (state) {
        const digits = getHedgeDigits();
        if (digits.error) {
            logToConsole(`[Hedge] ${digits.error}`, "error-msg");
            return;
        }
    }
    isAutoTradingHG = state;
    btnToggleAutoHG.textContent = state ? "Stop Auto Hedge" : "Start Auto Hedge";
    btnToggleAutoHG.classList.toggle('stream-active', state);

    [hgOverInput, hgUnderInput, hgStakeInput, hgDurationInput, hgPairsInput, hgMaxRunsInput, hgSignalCheckbox]
        .forEach(el => { if (el) el.disabled = state; });

    if (state) {
        releaseHedgeCooldown();
        hgRunsFired = 0;
        recentDigitHistoryHG = [];
        updateHedgeStatsUI();
        const digits = getHedgeDigits();
        logToConsole(hgSignalCheckbox.checked
            ? `[Hedge] Auto mode started. Waiting for the last 3 digits to all be ${hedgeGapDigits(digits.over, digits.under).join(' / ')} before entering (max ${hgMaxRunsInput.value} runs).`
            : `[Hedge] Auto mode started. Entering Over ${digits.over} + Under ${digits.under} back-to-back (max ${hgMaxRunsInput.value} runs).`, "success-msg");
    } else {
        logToConsole("[Hedge] Auto mode stopped.");
    }
}

if (btnBuyHG) btnBuyHG.addEventListener('click', async () => { if (await hgGate()) executeHedgePair("Manual entry"); });
if (btnToggleAutoHG) btnToggleAutoHG.addEventListener('click', async () => { if (isAutoTradingHG || await hgGate()) toggleAutoHG(!isAutoTradingHG); });
if (btnResetHG) btnResetHG.addEventListener('click', () => {
    hgRunsFired = 0; hgWinRuns = 0; hgLossRuns = 0; hgNetPL = 0;
    updateHedgeStatsUI();
    logToConsole("[Hedge] Stats reset.");
});
updateHedgeStatsUI();


// ---------------------------------------------------------------------
// HEDGING TOOL - quote-based strategies (Only Ups/Downs, Touch, No Touch,
// Ends Between/Outside, Stays Between/Goes Outside). Barriers are searched
// so each leg meets the minimum profit %, then both legs are bought together.
// ---------------------------------------------------------------------
const hgStrategySelect = document.getElementById('hg-strategy');
const hgBarrierPanel = document.getElementById('hg-barrier-panel');
const hgDigitPanel = document.getElementById('hg-digit-panel');
const hgBarDurationWrap = document.getElementById('hg-bar-duration-wrap');
const hgBarDuration = document.getElementById('hg-bar-duration');
const hgMinProfit = document.getElementById('hg-min-profit');
const hgBarrierNote = document.getElementById('hg-barrier-note');
const hgMarketPrice = document.getElementById('hg-market-price');
const hgMarketLabel = document.getElementById('hg-market-label');
const btnHgRefresh = document.getElementById('btn-hg-refresh');
const btnHgExecute = document.getElementById('btn-hg-execute');

const HG_STRATS = {
    updown:      { a: { label: 'Only Ups', type: 'RUNHIGH', noBarrier: true }, b: { label: 'Only Downs', type: 'RUNLOW', noBarrier: true },
                   durations: [2, 3, 4, 5, 6, 7, 8, 9, 10].map(v => ({ v, u: 't' })) },
    touch:       { a: { label: 'Touch upper',  type: 'ONETOUCH',   dir: 'wide',   sign: '+' },  b: { label: 'Touch lower',  type: 'ONETOUCH',   dir: 'wide',   sign: '-' } },
    notouch:     { a: { label: 'No Touch upper', type: 'NOTOUCH',  dir: 'narrow', sign: '+' },  b: { label: 'No Touch lower', type: 'NOTOUCH',  dir: 'narrow', sign: '-' } },
    endsbetween: { a: { label: 'Ends Between', type: 'EXPIRYRANGE', dir: 'narrow', range: true }, b: { label: 'Ends Outside', type: 'EXPIRYMISS', dir: 'wide', range: true } },
    hilotick:    { a: { label: 'High Tick', type: 'TICKHIGH', noBarrier: true }, b: { label: 'Low Tick', type: 'TICKLOW', noBarrier: true },
                   durations: [{ v: 5, u: 't' }], defaultMin: 300 },
    asian:       { a: { label: 'Asian Up', type: 'ASIANU', noBarrier: true }, b: { label: 'Asian Down', type: 'ASIAND', noBarrier: true },
                   durations: [5, 6, 7, 8, 9, 10].map(v => ({ v, u: 't' })), defaultMin: 50 },
    reset:       { a: { label: 'Reset Call', type: 'RESETCALL', noBarrier: true }, b: { label: 'Reset Put', type: 'RESETPUT', noBarrier: true },
                   durations: [5, 6, 7, 8, 9, 10].map(v => ({ v, u: 't' })), defaultMin: 50 },
    vanilla:     { a: { label: 'Long Call', type: 'VANILLALONGCALL', vanilla: true }, b: { label: 'Long Put', type: 'VANILLALONGPUT', vanilla: true } },
    stays:       { a: { label: 'Stays Between', type: 'RANGE',     dir: 'narrow', range: true }, b: { label: 'Goes Outside', type: 'UPORDOWN',   dir: 'wide', range: true } }
};
const hgPending = {};
let hgReqId = 900000;
let hgProposalStyle = 0;      // 0 = underlying_symbol, 1 = symbol (auto-switches if the API rejects one)
let hgQuotes = null;          // { strat, a, b, time }
let hgQuoting = false;
let hgDur = { v: 5, u: 't' }; // chosen automatically by hgRefreshQuotes
// Tried shortest first: ticks, then seconds. Unsupported durations are skipped when the API rejects the quote.
const HG_DURATIONS = [{ v: 5, u: 't' }, { v: 10, u: 't' }, ...[15, 30, 45, 60, 90, 120, 180, 300, 600, 900].map(v => ({ v, u: 's' }))];
const hgDurLabel = d => `${d.v} ${d.u === 't' ? 'tick' : d.u === 's' ? 'second' : d.u === 'h' ? 'hour' : d.u === 'd' ? 'day' : 'minute'}${d.v > 1 ? 's' : ''}`;
const hgSeenErrs = new Set();
const hgLimits = {};          // symbol -> contracts_for "available" list (or null if unavailable)
const hgLoggedLimits = new Set();

function hgParseDur(str) {
    const m = /^(\d+)([tsmhd])$/.exec(String(str || ''));
    return m ? { v: parseInt(m[1], 10), u: m[2] } : null;
}
const hgDurSecs = d => d.v * ({ s: 1, m: 60, h: 3600, d: 86400 }[d.u] || 1);

// Reads Deriv's real duration limits for this market (contracts_for) instead of guessing.
async function hgLoadLimits(symbol) {
    if (hgLimits[symbol] !== undefined) return hgLimits[symbol];
    const r = await hgProposal({ contracts_for: symbol, currency: currencyText.textContent || 'USD', product_type: 'basic' });
    const list = r.contracts_for && r.contracts_for.available;
    if (!Array.isArray(list)) {
        logToConsole(`[Hedge] Could not read Deriv's contract limits (${(r.error && r.error.message) || 'no data'}). Trying every duration instead.`, "system-msg");
        return (hgLimits[symbol] = null);
    }
    return (hgLimits[symbol] = list);
}

function hgDurAllowed(list, type, cand) {
    const entries = list.filter(e => e.contract_type === type);
    if (!entries.length) return false;
    return entries.some(e => {
        const mn = hgParseDur(e.min_contract_duration), mx = hgParseDur(e.max_contract_duration);
        if (!mn || !mx) return true;
        if (cand.u === 't') return mn.u === 't' && cand.v >= mn.v && cand.v <= mx.v;
        if (mn.u === 't') return false;
        const s = hgDurSecs(cand);
        return s >= hgDurSecs(mn) && s <= hgDurSecs(mx);
    });
}

function hgLogLimits(symbol, list, strat) {
    [strat.a, strat.b].forEach(leg => {
        const k = `${symbol}|${leg.type}`;
        if (hgLoggedLimits.has(k)) return;
        hgLoggedLimits.add(k);
        const rows = list.filter(e => e.contract_type === leg.type);
        if (!rows.length) { logToConsole(`[Hedge] Deriv does not list ${leg.type} for this market.`, "error-msg"); return; }
        logToConsole(`[Hedge] ${leg.label} (${leg.type}) allowed durations: ${rows.map(e => `${e.min_contract_duration}-${e.max_contract_duration}`).join(', ')}`, "system-msg");
        logToConsole(`[Hedge] ${leg.type} details from Deriv: ${JSON.stringify(rows[0]).slice(0, 450)}`, "system-msg");
    });
}

function hgProposal(payload) {
    return new Promise(resolve => {
        const id = ++hgReqId;
        hgPending[id] = resolve;
        optionsWebSocket.send(JSON.stringify({ ...payload, req_id: id }));
        setTimeout(() => { if (hgPending[id]) { delete hgPending[id]; resolve({ error: { message: 'quote timed out' } }); } }, 8000);
    });
}

function hgBarriers(leg, off, dec) {
    if (leg.vanilla) return { barrier: hgVanillaStrike() };
    const o = off.toFixed(dec);
    return leg.range ? { barrier: '+' + o, barrier2: '-' + o } : { barrier: leg.sign + o };
}

function hgContractParams(leg, off, dec) {
    return {
        amount: parseFloat(hgStakeInput.value), basis: 'stake', contract_type: leg.type,
        currency: currencyText.textContent || 'USD',
        duration: hgDur.v, duration_unit: hgDur.u,
        ...(leg.noBarrier ? {} : hgBarriers(leg, off, dec)),
        ...(/^TICK/.test(leg.type) ? { selected_tick: hgSelTick(leg) } : {})
    };
}

async function hgQuote(leg, off, dec) {
    for (let attempt = 0; attempt < 2; attempt++) {
        const symKey = hgProposalStyle === 0 ? 'underlying_symbol' : 'symbol';
        const r = await hgProposal({ proposal: 1, ...hgContractParams(leg, off, dec), [symKey]: marketDropdown.value });
        if (r.proposal) return r.proposal;
        if (attempt === 0 && r.error && /symbol|underlying|additional|unrecogni|schema/i.test(r.error.message || '')) { hgProposalStyle = 1 - hgProposalStyle; continue; }
        const em = (r.error && r.error.message) || 'unknown error';
        const k = `${leg.label}|${hgDurLabel(hgDur)}|${em}`;
        if (!hgSeenErrs.has(k)) {
            hgSeenErrs.add(k);
            logToConsole(`[Hedge] ${leg.label} quote rejected (${hgDurLabel(hgDur)}, barrier ${off.toFixed(dec)}): ${em}`, "error-msg");
        }
        return { error: r.error };
    }
}

// Finds the barrier offset closest to spot (highest win chance) that still meets minPct.
// "Invalid barrier" replies are treated as bounds (too close / too far) instead of aborting the search.
async function hgFindLeg(leg, minPct, startOff, dec) {
    if (leg.vanilla) {   // Vanilla: one quote at the chosen strike/expiry, no barrier search
        const q = await hgQuote(leg, 0, dec);
        if (q.error) return { error: q.error };
        const npc = hgVanillaNPC(q);
        if (!npc) return { error: { message: "Couldn't read the payout per point from Deriv's quote" } };
        if (!hgSeenErrs.has('vf|' + leg.type)) { hgSeenErrs.add('vf|' + leg.type); logToConsole(`[Hedge] ${leg.label} quote fields: ${JSON.stringify(q).slice(0, 380)}`, "system-msg"); }
        return { off: 0, q, pct: 0, npc };
    }
    if (leg.noBarrier) {   // Only Ups / Only Downs: no barrier, payout depends on tick count only
        const q = await hgQuote(leg, 0, dec);
        if (q.error) return { error: q.error };
        const pct = (q.payout - q.ask_price) / q.ask_price * 100;
        if (pct < minPct) return { error: { message: `${leg.label} pays only ${pct.toFixed(0)}% at ${hgDurLabel(hgDur)}` } };
        return { off: 0, q, pct };
    }
    const step = Math.pow(10, -dec);
    let lowBound = 0, highBound = Infinity;
    let okOff = null, badOff = null, best = null, lastMove = null, errs = 0, lastErr = null, rangeUsed = false;
    let off = startOff;
    for (let i = 0; i < 24; i++) {
        off = Math.max(step, Math.round(off / step) * step);
        if (off <= lowBound) off = lowBound + step;
        const q = await hgQuote(leg, off, dec);
        if (q.error) {
            lastErr = q.error;
            const msg = q.error.message || '';
            errs++;
            if (!/barrier/i.test(msg) || (errs >= 6 && !best)) return { error: q.error };
            const nums = (msg.match(/\d+(?:\.\d+)?/g) || []).map(Number).filter(n => n > 0).slice(0, 2);
            if (!rangeUsed && nums.length === 2 && nums[0] !== nums[1]) {
                const lo = Math.min(...nums), hi = Math.max(...nums);
                if (off < lo || off > hi) {
                    rangeUsed = true;
                    lowBound = Math.max(lowBound, lo - step);
                    highBound = Math.min(highBound, hi + step);
                    off = off < lo ? lo : hi;
                    continue;
                }
            }
            const small = /close|small|near|low|at least|minimum|less than/i.test(msg);
            const big = /far|large|big|high|at most|maximum|exceed|more than|greater/i.test(msg);
            const tooSmall = (small && !big) ? true : (big && !small) ? false : lastMove !== 'grow';
            if (tooSmall) {
                lowBound = Math.max(lowBound, off);
                off = isFinite(highBound) ? (off + highBound) / 2 : off * 2;
                lastMove = 'grow';
            } else {
                highBound = Math.min(highBound, off);
                off = lowBound > 0 ? (lowBound + off) / 2 : off / 2;
                lastMove = 'shrink';
            }
            continue;
        }
        const pct = (q.payout - q.ask_price) / q.ask_price * 100;
        const ok = pct >= minPct;
        if (ok) { okOff = off; best = { off, q, pct }; } else { badOff = off; }
        if (okOff !== null && badOff !== null) {
            if (Math.abs(okOff - badOff) <= step * 1.5) break;
            off = (okOff + badOff) / 2;
        } else {
            const grow = leg.dir === 'wide' ? !ok : ok;
            lastMove = grow ? 'grow' : 'shrink';
            let next = grow ? off * 2 : off / 2;
            if (grow && next >= highBound) next = (off + highBound) / 2;
            if (!grow && next <= lowBound) next = (off + lowBound) / 2;
            if (Math.abs(next - off) < step / 2 || next < step / 2 || next > startOff * 4096) break;
            off = next;
        }
    }
    if (best) return best;
    return { error: lastErr || { message: `no barrier found that gives ${minPct}% on ${leg.label}` } };
}

function hgStartOffset() {
    const prices = rfPriceHistory.map(p => (typeof p === 'object' ? p.price : p));
    const spot = parseFloat(liveTickValue.textContent) || 100;
    let avg = spot * 0.0005;
    if (prices.length >= 10) {
        let sum = 0;
        for (let i = 1; i < prices.length; i++) sum += Math.abs(prices[i] - prices[i - 1]);
        avg = sum / (prices.length - 1);
    }
    return avg * Math.sqrt(Math.max(1, hgDur.u === 't' ? hgDur.v : hgDurSecs(hgDur) / 2));
}

function hgShowCard(id, leg, res) {
    const cur = currencyText.textContent || 'USD';
    document.getElementById(`hg-card-${id}-title`).textContent = leg.label;
    if (!res || res.error) {
        document.getElementById(`hg-card-${id}-payout`).textContent = '--';
        document.getElementById(`hg-card-${id}-profit`).textContent = res && res.error ? res.error.message : '--';
        return;
    }
    if (leg.vanilla) {
        document.getElementById(`hg-card-${id}-payout`).textContent = `${res.npc} / point`;
        document.getElementById(`hg-card-${id}-profit`).textContent =
            `Premium ${res.q.ask_price.toFixed(2)} ${cur} | break-even ${(res.q.ask_price / res.npc).toFixed(2)} pts (this leg alone)`;
        return;
    }
    const stake = res.q.ask_price;
    document.getElementById(`hg-card-${id}-payout`).textContent = `${res.q.payout.toFixed(2)} ${cur}`;
    document.getElementById(`hg-card-${id}-profit`).textContent =
        `Profit ${(res.q.payout - stake).toFixed(2)} ${cur} (${res.pct.toFixed(2)}%) | ${leg.noBarrier ? (/^TICK/.test(leg.type) ? 'tick #' + hgSelTick(leg) : 'no barrier') : 'barrier \u00b1' + res.off}`;
}

async function hgRefreshQuotes() {
    if (hgQuoting) return false;
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) { logToConsole("Error: connect the stream first.", "error-msg"); return false; }
    const key = hgStrategySelect.value;
    const strat = HG_STRATS[key];
    if (!strat) return false;
    if (hgAutoPctOn()) {
        const ap = hgAutoPctInfo();
        hgAutoPctSync(false);
        if (!ap.ok) {
            hgQuotes = null;
            hgBarrierNote.style.color = 'var(--accent-red)';
            hgBarrierNote.textContent = ap.msg;
            logToConsole(`[Hedge] ${ap.msg}`, "error-msg");
            return false;
        }
    }
    const minPct = parseFloat(hgMinProfit.value) || 100;
    const shown = (liveTickValue.textContent.split('.')[1] || '').length;
    const dec = Math.max(getSymbolDecimals(marketDropdown.value), shown);
    hgSeenErrs.clear();
    hgQuoting = true;
    btnHgRefresh.disabled = true;
    hgBarrierNote.textContent = 'Fetching quotes...';
    try {
        const limits = await hgLoadLimits(marketDropdown.value);
        const custom = key === 'vanilla' ? null : hgCustomDur();
        const baseList = key === 'vanilla' ? [hgVanillaDur()] : (custom ? [custom] : (strat.durations || HG_DURATIONS));
        let tryList = baseList;
        if (limits) {
            if (key === 'vanilla' && !limits.some(e => e.contract_type === 'VANILLALONGCALL')) {
                hgQuotes = null;
                hgBarrierNote.textContent = 'Deriv does not list Vanilla options for this market. Pick another market.';
                logToConsole('[Hedge] Deriv does not list Vanilla options for this market.', "error-msg");
                return false;
            }
            hgLogLimits(marketDropdown.value, limits, strat);
            tryList = baseList.filter(d => hgDurAllowed(limits, strat.a.type, d) && hgDurAllowed(limits, strat.b.type, d));
            if (custom && !tryList.length) {
                hgQuotes = null;
                const dmsg = `Deriv does not allow ${hgDurLabel(custom)} for ${strat.a.label} + ${strat.b.label} on this market. ${hgDurRangeText(limits, strat)}`;
                hgBarDuration.value = `${hgDurLabel(custom)} (not allowed)`;
                hgBarrierNote.style.color = 'var(--accent-red)';
                hgBarrierNote.textContent = dmsg;
                logToConsole(`[Hedge] ${dmsg}`, "error-msg");
                return false;
            }
            if (!tryList.length) {
                tryList = baseList;
                logToConsole("[Hedge] None of the preset durations match Deriv's limits for this pair; trying them anyway.", "error-msg");
            }
        }
        let a, b;
        for (const dur of tryList) {
            hgDur = dur;
            hgBarrierNote.textContent = `Fetching quotes (trying ${hgDurLabel(dur)})...`;
            const start = hgStartOffset();
            [a, b] = await Promise.all([hgFindLeg(strat.a, minPct, start, dec), hgFindLeg(strat.b, minPct, start, dec)]);
            if (!a.error && !b.error) break;
        }
        hgBarDuration.value = `${hgDurLabel(hgDur)} (${key === 'vanilla' ? 'selected' : custom ? 'your setting' : 'auto'})`;
        hgShowCard('a', strat.a, a);
        hgShowCard('b', strat.b, b);
        if (a.error || b.error) {
            hgQuotes = null;
            const msg = (a.error || b.error).message;
            hgBarrierNote.textContent = `Could not build the hedge: ${msg}`;
            logToConsole(`[Hedge] Quote failed: ${msg}`, "error-msg");
            return false;
        }
        hgQuotes = { strat: key, a, b, dec, dur: hgDur, time: Date.now(), minPct };
        if (typeof sbOnQuotes === 'function') sbOnQuotes();
        if (typeof hvOnQuotes === 'function') hvOnQuotes();
        const cost = (a.q.ask_price + b.q.ask_price).toFixed(2);
        if (key === 'vanilla') {
            const prem = a.q.ask_price + b.q.ask_price, curV = currencyText.textContent || 'USD';
            hgBarrierNote.style.color = '';
            hgBarrierNote.textContent = `Expiry ${hgDurLabel(hgDur)}, strike ${hgVanillaStrike()}. Total premium ${prem.toFixed(2)} ${curV} (your maximum loss). To profit, the price must finish more than ${(prem / a.npc).toFixed(2)} points above or ${(prem / b.npc).toFixed(2)} points below the strike.`;
            logToConsole(`[Hedge] Vanilla quotes ready: premium ${prem.toFixed(2)} ${curV}, payout per point ${a.npc} (call) / ${b.npc} (put).`, "success-msg");
            return true;
        }
        const tot = a.q.ask_price + b.q.ask_price, cur = currencyText.textContent || 'USD';
        const netA = a.q.payout - tot, netB = b.q.payout - tot, sg = x => (x >= 0 ? '+' : '') + x.toFixed(2);
        const locked = netA <= 0 || netB <= 0;
        hgBarrierNote.textContent = `Duration ${hgDurLabel(hgDur)}. Total stake ${cost} ${cur}. If ${strat.a.label} wins: ${sg(netA)}. If ${strat.b.label} wins: ${sg(netB)}. If both lose: -${cost}.` +
            (locked ? (key === 'reset'
                ? ' NOTE: one leg winning does not cover both stakes. This pair only profits when BOTH legs win (price finishes between the entry spot and the mid-trade reset spot).'
                : ' WARNING: a win on at least one leg does not cover both stakes, so this pair loses money even when a leg wins. Pick a strategy or barrier where each leg pays more than 100%.') : '');
        hgBarrierNote.style.color = locked ? 'var(--accent-red)' : '';
        logToConsole(`[Hedge] Quotes ready: ${strat.a.label} ${a.pct.toFixed(0)}% / ${strat.b.label} ${b.pct.toFixed(0)}%.`, "success-msg");
        return true;
    } finally {
        hgQuoting = false;
        btnHgRefresh.disabled = !(optionsWebSocket && optionsWebSocket.readyState === WebSocket.OPEN);
    }
}

async function hgExecuteBarrierHedge() {
    if (isTradingLocked()) { logToConsole(tradingLockMessage(), "error-msg"); return; }
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) { logToConsole("Error: connect the stream first.", "error-msg"); return; }
    if (!(await hgGate())) return;
    if (!hgQuotes || hgQuotes.strat !== hgStrategySelect.value || Date.now() - hgQuotes.time > 20000 || hgAutoPctStale()) {
        if (!(await hgRefreshQuotes())) return;
    }
    hgDur = hgQuotes.dur;
    const strat = HG_STRATS[hgQuotes.strat];
    const stake = parseFloat(hgStakeInput.value);
    const runToken = "HEDGE_" + Date.now();
    challengeBatchExpectedCounts[runToken] = 2;
    batchSyncExpected[runToken] = 2;
    hgRunState[runToken] = { open: 2, profit: 0, legs: 2 };
    const payloads = [['a', strat.a], ['b', strat.b]].map(([id, leg]) => JSON.stringify({
        buy: 1, price: stake, subscribe: 1,
        parameters: { ...hgContractParams(leg, hgQuotes[id].off, hgQuotes.dec), underlying_symbol: marketDropdown.value },
        passthrough: { bulkRunId: runToken }
    }));
    const dur = hgDur;
    const sbQ = hgQuotes;
    hgQuotes = null; // force a fresh quote next time
    logToConsole("[Hedge] Waiting for the next tick so both legs enter on the same spot...");
    // Both buys go out back-to-back right as a tick arrives, so both legs share the entry (and exit) tick.
    hgFireOnNextTick(() => {
        payloads.forEach(p => optionsWebSocket.send(p));
        hgRunsFired += 1;
        updateHedgeStatsUI();
        logToConsole(`[Hedge] Executed ${strat.a.label} + ${strat.b.label} on the same tick (${(stake * 2).toFixed(2)} total stake).`, "success-msg");
        hgStartCountdown(runToken, dur);
        if (sbQ && sbQ.strat === 'stays' && typeof sbArm === 'function') sbArm(runToken, dur, sbQ);
        else if (sbQ && typeof hvArm === 'function') hvArm(runToken, dur, sbQ);
    });
}

let hgPrevKey = null;
function applyHedgeStrategyUI() {
    const isVan = hgStrategySelect.value === 'vanilla';
    document.getElementById('hg-vanilla-pick').style.display = isVan ? 'flex' : 'none';
    document.getElementById('hg-min-profit-wrap').style.display = isVan ? 'none' : '';
    if (isVan) hgPopulateVanilla();
    const isTick = hgStrategySelect.value === 'hilotick';
    document.getElementById('hg-tick-pick').style.display = isTick ? 'flex' : 'none';
    document.getElementById('hg-tick-note').style.display = isTick ? 'block' : 'none';
    const sDef = HG_STRATS[hgStrategySelect.value], prevDef = hgPrevKey && HG_STRATS[hgPrevKey];
    if (sDef && sDef.defaultMin) hgMinProfit.value = sDef.defaultMin;
    else if (prevDef && prevDef.defaultMin) hgMinProfit.value = 500;
    hgPrevKey = hgStrategySelect.value;
    const isDigits = hgStrategySelect.value === 'digits';
    hgDigitPanel.style.display = isDigits ? 'block' : 'none';
    hgBarrierPanel.style.display = isDigits ? 'none' : 'block';
    hgBarDurationWrap.style.display = isDigits ? 'none' : 'flex';
    const hgCdRow = document.getElementById('hg-cdur-row');
    if (hgCdRow) hgCdRow.style.display = isVan ? 'none' : 'flex';
    if (isAutoTradingHG) toggleAutoHG(false);
    hgQuotes = null;
    const strat = HG_STRATS[hgStrategySelect.value];
    if (strat) { hgShowCard('a', strat.a, null); hgShowCard('b', strat.b, null); }
    hgBarrierNote.textContent = 'Press Refresh quotes to find barriers that meet your minimum profit on both legs.';
    if (typeof sbApplyVisibility === 'function') sbApplyVisibility();
    if (typeof hvApplyVisibility === 'function') hvApplyVisibility();
    if (typeof hcSync === 'function') hcSync();
    if (typeof hgAutoPctSync === 'function') hgAutoPctSync(true);
}

// =====================================================================
// AUTO PROFIT % - the minimum profit per leg is worked out from the target you still need,
// so the hedge asks for exactly enough to land on the target instead of chasing a bigger payout.
// Uses the Session Tracker and/or Challenge Mode; if both are running, the nearest target wins.
// =====================================================================
const hgAutoPctBox = document.getElementById('hg-auto-pct');
const hgAutoPctRow = document.getElementById('hg-auto-pct-row');
const hgAutoPctNote = document.getElementById('hg-auto-pct-note');
let hgManualPct = null;                       // the value you typed, kept aside while Auto is on
try { if (hgAutoPctBox && localStorage.getItem('hg_auto_pct') === '1') hgAutoPctBox.checked = true; } catch (e) { /* ignore */ }

const hgAutoApplicable = () => { const k = hgStrategySelect.value; return k !== 'digits' && k !== 'vanilla'; };
function hgAutoPctOn() { return !!(hgAutoPctBox && hgAutoPctBox.checked) && hgAutoApplicable(); }

// One winning leg must repay BOTH stakes and still net what is left of the target:
//   stake * pct/100 - stake >= remaining   ->   pct = (remaining + stake) / stake * 100
// Reset Call / Reset Put only profit when both legs win, so there the two payouts add up instead.
const hgAutoSteps = () => { const el = document.getElementById('hg-auto-steps'); const n = el ? parseInt(el.value, 10) : 2; return n >= 1 && n <= 4 ? n : 2; };
// Milestones: what is still needed is shared equally between the milestones still ahead. Past a milestone
// (or after a loss) it re-balances, so it never asks for a sliver and never for more than the target needs.
function hgMilestone(total, profit, n) {
    const size = total / n;
    const reached = Math.max(0, Math.min(n - 1, Math.floor((profit + 0.004) / size)));
    return { need: (total - profit) / (n - reached), index: reached + 1, of: n };
}
function hgAutoPctInfo(keyArg, forceDaily) {
    const key = keyArg || hgStrategySelect.value;
    const stake = parseFloat(hgStakeInput.value);
    if (!(stake > 0)) return { ok: false, msg: 'Auto: enter a stake per leg first.' };
    try {
        if (typeof checkSessionRollover === 'function') checkSessionRollover();
        if (typeof checkChallengeRollover === 'function') checkChallengeRollover();
    } catch (e) { /* use whatever is stored */ }
    const targets = [];
    if (sessionState.active) targets.push({ src: 'session target', total: sessionTargetAmount(), profit: sessionState.sessionProfit });
    if (challengeState.active && !challengeState.completed) targets.push({ src: 'challenge day target', total: challengeDayTargetAmount(), profit: challengeState.dayProfit });
    if (typeof hxTargetAmt === 'function' && hxTargetAmt() > 0 && (forceDaily || hx.on)) targets.push({ src: 'daily target', total: hxTargetAmt(), profit: hxDayGet().net });
    if (!targets.length) return { ok: false, msg: 'Auto needs the Session Tracker or Challenge Mode running. Start one of them, or switch Auto off to type a % yourself.' };
    const N = hgAutoSteps();
    targets.forEach(t => { t.rem = t.total - t.profit; if (t.rem > 0.004) Object.assign(t, hgMilestone(t.total, t.profit, N)); });
    const open = targets.filter(t => t.rem > 0.004).sort((a, b) => a.need - b.need);
    if (!open.length) return { ok: false, msg: 'Your target is already reached, so there is nothing left to chase. Switch Auto off to use a manual %.' };
    const t = open[0];
    const bothWin = key === 'reset';
    const raw = bothWin ? 50 * t.need / stake : 100 * (t.need + stake) / stake;
    const pct = Math.max(20, Math.ceil(raw));
    const how = N > 1
        ? `the ${t.src} needs $${t.rem.toFixed(2)} more, taken in ${N} milestones. Milestone ${t.index} of ${N} asks for $${t.need.toFixed(2)}, so`
        : `the ${t.src} needs $${t.rem.toFixed(2)} more, so`;
    let msg = bothWin
        ? `Auto: ${how} (Reset only profits when both legs win) each leg must pay at least ${pct}%.`
        : `Auto: ${how} each leg must pay at least ${pct}% (a winning leg has to cover the other leg's stake and still net that).`;
    if (open.length > 1) msg += ' (Using the nearer of your targets.)';
    const warn = !bothWin && pct > 1500;
    if (warn) {
        const sug = Math.max(0.35, Math.ceil(t.need / 4 * 100) / 100);
        msg += ` That is very high, so the barriers would sit far from the price. A stake of about $${sug.toFixed(2)} per leg would only need 500%.`;
    }
    return { ok: true, pct, rem: t.rem, need: t.need, index: t.index, of: N, src: t.src, msg, warn };
}

// Keeps the % box, its lock and the explanation line in step with Auto on/off and the current target.
function hgAutoPctSync(fromSwitch) {
    if (!hgAutoPctBox) return;
    const k = hgStrategySelect.value;
    hgAutoPctRow.style.display = hgAutoApplicable() ? 'flex' : 'none';
    const stepsRow = document.getElementById('hg-auto-steps-row');
    if (stepsRow) stepsRow.style.display = hgAutoApplicable() ? 'flex' : 'none';
    if (hgAutoPctOn()) {
        if (hgManualPct === null) hgManualPct = hgMinProfit.value;
        else if (fromSwitch) hgManualPct = String((HG_STRATS[k] && HG_STRATS[k].defaultMin) || 500);   // the new strategy's own default
        hgMinProfit.readOnly = true;
        const info = hgAutoPctInfo();
        if (info.ok) hgMinProfit.value = info.pct;
        hgAutoPctNote.textContent = info.msg;
        hgAutoPctNote.style.color = (!info.ok || info.warn) ? 'var(--accent-red)' : '';
    } else {
        if (hgManualPct !== null) { hgMinProfit.value = hgManualPct; hgManualPct = null; }
        hgMinProfit.readOnly = false;
        hgAutoPctNote.textContent = '';
    }
}

// True when the quotes on screen were built for a different % than Auto wants now (e.g. a batch just settled).
function hgAutoPctStale() {
    if (!hgAutoPctOn() || !hgQuotes) return false;
    const info = hgAutoPctInfo();
    return !info.ok || hgQuotes.minPct !== info.pct;
}

if (hgAutoPctBox) hgAutoPctBox.addEventListener('change', () => {
    try { localStorage.setItem('hg_auto_pct', hgAutoPctBox.checked ? '1' : '0'); } catch (e) { /* ignore */ }
    if (hgAutoPctBox.checked) hgManualPct = hgMinProfit.value;
    hgQuotes = null;                                   // quotes were built for the old %
    hgAutoPctSync(false);
});
const hgAutoStepsSel = document.getElementById('hg-auto-steps');
try { const sv = localStorage.getItem('hg_auto_steps'); if (hgAutoStepsSel && sv && ['1', '2', '3', '4'].includes(sv)) hgAutoStepsSel.value = sv; } catch (e) { /* ignore */ }
if (hgAutoStepsSel) hgAutoStepsSel.addEventListener('change', () => {
    try { localStorage.setItem('hg_auto_steps', hgAutoStepsSel.value); } catch (e) { /* ignore */ }
    hgQuotes = null;
    hgAutoPctSync(false);
});
if (hgStakeInput) hgStakeInput.addEventListener('input', () => { if (hgAutoPctBox && hgAutoPctBox.checked) hgAutoPctSync(false); });
setInterval(() => { if (hgAutoPctBox && hgAutoPctBox.checked) hgAutoPctSync(false); }, 3000);   // follows the session / challenge profit


// =====================================================================
// HEDGE CHART TYPE - tick line or real candlesticks (1 min ... 1 hour), shared by the hedge visuals
// Candles come from Deriv's own ticks_history (style=candles) and are kept live by ohlc updates.
// This feed has its own request ids, so it never mixes with the Rise/Fall candle feed.
// =====================================================================
const HC_REQ_BASE = 1700000;
const HC_OK = ['touch', 'notouch', 'endsbetween', 'reset'];    // hedge visuals that can show candles ('stays' always can)
const HC_GRANS = [60, 120, 180, 300, 600, 900, 1800, 3600];
const hcCtl = document.getElementById('hg-chart-ctl');
const hcGranSel = document.getElementById('hc-gran');
const hcStatusEl = document.getElementById('hc-status');
const hc = { mode: 'ticks', wantGran: 60, gran: 60, symbol: null, candles: [], subId: null, reqId: 0, reqSeq: 0,
             loading: false, lastMsg: 0, lastSubAt: 0, skew: 0, skewSet: false, err: null };
try {
    const m = localStorage.getItem('hg_chart_mode'), g = parseInt(localStorage.getItem('hg_chart_gran'), 10);
    if (m === 'candles' || m === 'ticks') hc.mode = m;
    if (HC_GRANS.includes(g)) hc.wantGran = g;
} catch (e) { /* storage unavailable: defaults are fine */ }
if (hcGranSel) hcGranSel.value = String(hc.wantGran);

const hcGranLabel = g => g >= 3600 ? `${g / 3600}h` : `${g / 60}m`;
const hcStrategyOK = () => { const k = hgStrategySelect.value; return k === 'stays' || HC_OK.includes(k); };
// True when a draw should use candles (falls back to the tick line while the candles are still loading).
const hcUse = key => hc.mode === 'candles' && hc.candles.length >= 2 && (key === 'stays' || HC_OK.includes(key));
function hcRedraw() {
    if (typeof sbSchedule === 'function') sbSchedule();
    if (typeof hvSchedule === 'function') hvSchedule();
}

function hcStatus() {
    if (!hcStatusEl) return;
    let t = '';
    if (hc.mode === 'candles') {
        const k = hgStrategySelect.value;
        if (k === 'digits') t = '';
        else if (!hcStrategyOK()) t = k === 'vanilla' ? 'Vanilla shows a payoff curve, so there are no candles.' : 'This contract is decided tick by tick, so the tick chart is used.';
        else if (hc.err) t = hc.err;
        else if (hc.loading || hc.candles.length < 2) t = 'Loading candles...';
        else t = `${hcGranLabel(hc.gran)} candles, live`;
    }
    hcStatusEl.textContent = t;
}

function hcSync() {
    if (!hcCtl) return;
    hcCtl.style.display = hgStrategySelect.value === 'digits' ? 'none' : 'flex';
    hcCtl.querySelectorAll('.hc-btn').forEach(b => b.classList.toggle('on', b.dataset.hcMode === hc.mode));
    if (hcGranSel) hcGranSel.style.display = hc.mode === 'candles' ? '' : 'none';
    hcStatus();
    hcEnsure();
    hcRedraw();
}

function hcUnsub() {
    if (hc.subId && optionsWebSocket && optionsWebSocket.readyState === WebSocket.OPEN) optionsWebSocket.send(JSON.stringify({ forget: hc.subId }));
    hc.subId = null; hc.reqId = 0; hc.loading = false;
}

function hcSubscribe() {
    if (Date.now() - hc.lastSubAt < 3000) return;          // a retry on the next tick if this is too soon
    hc.lastSubAt = Date.now();
    if (hc.subId) { optionsWebSocket.send(JSON.stringify({ forget: hc.subId })); hc.subId = null; }
    hc.symbol = marketDropdown.value; hc.gran = hc.wantGran;
    hc.candles = []; hc.loading = true; hc.err = null; hc.lastMsg = Date.now();
    hc.reqId = HC_REQ_BASE + (++hc.reqSeq);
    optionsWebSocket.send(JSON.stringify({ ticks_history: hc.symbol, end: 'latest', style: 'candles', granularity: hc.gran, count: 120, subscribe: 1, req_id: hc.reqId }));
    hcStatus();
}

// Keeps the candle feed matched to the market and timeframe, and only runs while a candle chart is on screen.
function hcEnsure() {
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) return;
    const want = hc.mode === 'candles' && hcStrategyOK();
    if (!want) { if (hc.subId || hc.reqId) hcUnsub(); return; }
    // retry if the feed went quiet (another feature's "forget all candles" can drop ours) or the first reply never came
    const stale = (hc.subId && Date.now() - hc.lastMsg > 15000) || (hc.loading && Date.now() - hc.lastSubAt > 10000);
    if (!hc.reqId || hc.symbol !== marketDropdown.value || hc.gran !== hc.wantGran || stale) hcSubscribe();
}
function hcOnTick() { if (hc.mode === 'candles' || hc.subId || hc.reqId) hcEnsure(); }

// Called first for every socket message; returns true when the message belonged to this feed.
function hcOnMessage(m) {
    const rid = m.req_id || (m.echo_req && m.echo_req.req_id);
    if (!rid || rid < HC_REQ_BASE || rid >= HC_REQ_BASE + 100000) return false;
    const subId = m.subscription && m.subscription.id;
    if (rid !== hc.reqId) {                                        // an older subscription (market or timeframe changed)
        if (subId && optionsWebSocket && optionsWebSocket.readyState === WebSocket.OPEN) optionsWebSocket.send(JSON.stringify({ forget: subId }));
        return true;
    }
    if (m.error) {
        hc.err = m.error.message || 'Could not load candles.'; hc.loading = false; hcStatus();
        logToConsole(`[Hedge chart] Candles unavailable: ${hc.err}`, "error-msg");
        return true;
    }
    if (subId) hc.subId = subId;
    hc.lastMsg = Date.now();
    if (m.msg_type === 'candles' && Array.isArray(m.candles)) {
        hc.candles = m.candles.map(c => ({ t: Number(c.epoch) * 1000, o: parseFloat(c.open), h: parseFloat(c.high), l: parseFloat(c.low), c: parseFloat(c.close) }));
        hc.loading = false; hc.err = null; hcStatus();
    } else if (m.msg_type === 'ohlc' && m.ohlc) {
        const o = m.ohlc, t = Number(o.open_time) * 1000;
        const cd = { t, o: parseFloat(o.open), h: parseFloat(o.high), l: parseFloat(o.low), c: parseFloat(o.close) };
        const last = hc.candles[hc.candles.length - 1];
        if (last && last.t === t) hc.candles[hc.candles.length - 1] = cd;
        else if (!last || t > last.t) { hc.candles.push(cd); if (hc.candles.length > 150) hc.candles.shift(); }
        const ep = Number(o.epoch);
        if (isFinite(ep) && ep > 0) {                              // server clock vs this device, so trade markers line up with the candles
            const s = Date.now() - ep * 1000;
            hc.skew = hc.skewSet ? hc.skew * 0.85 + s * 0.15 : s; hc.skewSet = true;
        }
        if (hc.loading) { hc.loading = false; hcStatus(); }
    }
    hcRedraw();
    return true;
}

if (hcCtl) hcCtl.addEventListener('click', ev => {
    const b = ev.target.closest('.hc-btn');
    if (!b) return;
    hc.mode = b.dataset.hcMode === 'candles' ? 'candles' : 'ticks';
    try { localStorage.setItem('hg_chart_mode', hc.mode); } catch (e) { /* ignore */ }
    hcSync();
});
if (hcGranSel) hcGranSel.addEventListener('change', () => {
    hc.wantGran = parseInt(hcGranSel.value, 10) || 60;
    try { localStorage.setItem('hg_chart_gran', String(hc.wantGran)); } catch (e) { /* ignore */ }
    hc.lastSubAt = 0;
    hcSync();
});

// ---- candle geometry helpers used by the two hedge charts ----
function hcTickMs(T) {
    const n = T.length;
    if (n < 3) return 2000;
    const k = Math.min(n - 1, 8);
    return Math.max(300, (T[n - 1].tm - T[n - 1 - k].tm) / k);
}
const hcExpiry = (dur, tEntry, T) => dur.u === 't' ? tEntry + dur.v * hcTickMs(T) : tEntry + hgDurSecs(dur) * 1000;

// Time window (device clock, ms) the candle chart shows: the latest candles, a little empty room on the
// right, and wide enough to hold the whole trade from entry to expiry.
function hcWindow(tNow, tEntry, tExp) {
    const g = hc.gran * 1000, last = hc.candles[hc.candles.length - 1];
    const lastEnd = last ? last.t + hc.skew + g : tNow;
    let t1 = Math.max(lastEnd, tNow) + g * 2.5;
    if (tExp) t1 = Math.max(t1, tExp + g * 1.5);
    let n = 36;
    if (tEntry) n = Math.max(n, Math.ceil((t1 - tEntry) / g) + 8);
    n = Math.min(n, 110);
    return { t0: t1 - n * g, t1 };
}
function hcRange(win) {
    const g = hc.gran * 1000;
    let lo = Infinity, hi = -Infinity;
    for (const c of hc.candles) {
        const t = c.t + hc.skew;
        if (t + g < win.t0 || t > win.t1) continue;
        if (c.l < lo) lo = c.l;
        if (c.h > hi) hi = c.h;
    }
    return isFinite(lo) ? { lo, hi } : null;
}

// Draws the candles (green up, red down) and the time labels. xT maps device time to x, Y maps price to y.
function hcDraw(ctx, win, xT, Y, box, C) {
    const g = hc.gran * 1000;
    const slot = Math.max(1, xT(win.t0 + g) - xT(win.t0));
    const bw = Math.max(1, Math.min(14, slot * 0.7));
    ctx.save();
    ctx.beginPath(); ctx.rect(box.left, box.top - 2, box.right - box.left, box.bottom - box.top + 4); ctx.clip();
    ctx.setLineDash([]); ctx.lineWidth = 1;
    for (const c of hc.candles) {
        const t = c.t + hc.skew;
        if (t + g < win.t0 || t > win.t1) continue;
        const xc = (xT(t) + xT(t + g)) / 2;
        const col = c.c >= c.o ? C.green : C.red;
        ctx.strokeStyle = col; ctx.fillStyle = col;
        ctx.beginPath(); ctx.moveTo(xc, Y(c.h)); ctx.lineTo(xc, Y(c.l)); ctx.stroke();
        const yo = Y(c.o), yc = Y(c.c);
        ctx.fillRect(xc - bw / 2, Math.min(yo, yc), bw, Math.max(1, Math.abs(yo - yc)));
    }
    ctx.restore();
    // time labels along the bottom
    const step = Math.max(1, Math.ceil(56 / slot)), stepMs = g * step;
    ctx.fillStyle = C.dim; ctx.textAlign = 'center';
    for (let t = Math.ceil((win.t0 - hc.skew) / stepMs) * stepMs; t + hc.skew <= win.t1; t += stepMs) {
        const x = xT(t + hc.skew);
        if (x < box.left + 14 || x > box.right - 14) continue;
        ctx.fillText(new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }), x, box.ch - 8);
    }
}

// =====================================================================
// HEDGE DURATION - Auto by default, or type your own (ticks / seconds / minutes / hours / days)
// =====================================================================
const hgCustomVal = document.getElementById('hg-cdur-val');
const hgCustomUnit = document.getElementById('hg-cdur-unit');
const hgCustomAuto = document.getElementById('hg-cdur-auto');
function hgCustomDur() {
    if (!hgCustomVal) return null;
    const v = parseInt(hgCustomVal.value, 10);
    return v > 0 ? { v, u: hgCustomUnit.value } : null;
}
// What Deriv allows for this pair, for the "not allowed" message.
function hgDurRangeText(limits, strat) {
    const nice = s => { const d = hgParseDur(s); return d ? hgDurLabel(d) : s; };
    const parts = [strat.a, strat.b].map(leg => {
        const ranges = [...new Set(limits.filter(e => e.contract_type === leg.type && e.min_contract_duration && e.max_contract_duration)
            .map(e => `${nice(e.min_contract_duration)} to ${nice(e.max_contract_duration)}`))];
        return ranges.length ? `${leg.label}: ${ranges.join(' or ')}` : null;
    }).filter(Boolean);
    return parts.length ? `Allowed: ${parts.join('; ')}.` : '';
}
function hgCustomChanged() {
    const c = hgCustomDur();
    hgQuotes = null;                                   // quotes were for the old duration
    hgBarDuration.value = c ? `${hgDurLabel(c)} (your setting - press Refresh quotes)` : 'Auto (ticks first, then minutes)';
    hgBarrierNote.style.color = '';
    hgBarrierNote.textContent = 'Press Refresh quotes to find barriers that meet your minimum profit on both legs.';
}
if (hgCustomVal) hgCustomVal.addEventListener('input', hgCustomChanged);
if (hgCustomUnit) hgCustomUnit.addEventListener('change', () => { if (hgCustomDur()) hgCustomChanged(); });
if (hgCustomAuto) hgCustomAuto.addEventListener('click', () => { hgCustomVal.value = ''; hgCustomChanged(); });


// =====================================================================
// STAYS BETWEEN / GOES OUTSIDE - Deriv-style live visual
// Shows the price path against both barrier sets: the inner pair (Stays Between,
// green) and the outer pair (Goes Outside, red), plus the amber gap between them
// where both legs lose. Preview before you trade, live while it runs, result after.
// =====================================================================
const sbBox = document.getElementById('hg-stays-visual');
const sbCanvas = document.getElementById('sb-canvas');
const sbCtx = sbCanvas ? sbCanvas.getContext('2d') : null;
const sbEl = id => document.getElementById(id);
const sb = {
    mode: 'preview',            // preview | armed | live | done
    symbol: null, ticks: [], dec: 2,
    offIn: null, offOut: null, payIn: null, payOut: null, askIn: null, askOut: null,
    runId: null, dur: null, armIdx: 0, entryIdx: 0, entry: null, confirmed: false,
    hiIn: null, loIn: null, hiOut: null, loOut: null,
    scanIdx: 0, inTouch: null, outTouch: null,
    legs: {}, net: null, raf: 0
};
const sbVisible = () => !!sbBox && hgStrategySelect.value === 'stays';
const sbFmt = v => (v == null || !isFinite(v)) ? '--' : Number(v).toFixed(sb.dec);
const sbMoney = v => (v >= 0 ? '+' : '-') + '$' + Math.abs(v).toFixed(2);
const sbRunning = () => sb.mode === 'armed' || sb.mode === 'live' || sb.mode === 'done';
// Last tick that belongs to the contract (tick contracts stop after their duration).
function sbCurIdx() {
    const n = sb.ticks.length - 1;
    if (sbRunning() && sb.dur && sb.dur.u === 't') return Math.min(n, (sb.confirmed ? sb.entryIdx : sb.armIdx) + sb.dur.v);
    return n;
}

function sbApplyVisibility() {
    if (!sbBox) return;
    const on = sbVisible();
    sbBox.style.display = on ? 'block' : 'none';
    if (on && sb.mode === 'preview') { sb.offIn = null; sb.offOut = null; }   // quotes were cleared by the switch
    if (on) { sbUpdateUI(); sbSchedule(); }
}

function sbOnTick() {
    const p = parseFloat(liveTickValue.textContent);
    if (!isFinite(p)) return;
    const sym = marketDropdown.value;
    if (sb.symbol !== sym && (sb.mode === 'preview' || sb.mode === 'done')) {
        sb.symbol = sym; sb.ticks = []; sb.mode = 'preview'; sb.offIn = null; sb.offOut = null;
    }
    const shown = (liveTickValue.textContent.split('.')[1] || '').length;
    sb.dec = Math.max(getSymbolDecimals(sym), shown);
    if (sb.mode === 'done') return;
    sb.ticks.push({ p, tm: Date.now() });
    if (sb.mode === 'preview' && sb.ticks.length > 80) sb.ticks.shift();
    if (sb.mode === 'armed') sbTryConfirm();
    if (sb.mode === 'live') sbScan();
    if (sbVisible()) sbSchedule();
}

// The entry spot is the first tick after the buy. Find it in the buffer once Deriv reports it.
function sbTryConfirm() {
    if (sb.confirmed || sb.entry == null) return;
    const n = sb.ticks.length;
    let idx = -1;
    for (let i = sb.armIdx + 1; i < n; i++) {
        if (Math.abs(sb.ticks[i].p - sb.entry) < 1e-7 * Math.max(1, Math.abs(sb.entry))) { idx = i; break; }
    }
    if (idx < 0 && n > sb.armIdx + 3) idx = sb.armIdx + 1;   // fallback: the tick right after the buy
    if (idx < 0) return;
    sb.entryIdx = idx; sb.confirmed = true; sb.mode = 'live';
    sb.scanIdx = idx + 1; sb.inTouch = null; sb.outTouch = null;
    sbScan();
}

// Watches every tick after the entry for a touch of either barrier set.
function sbScan() {
    if (!sb.confirmed || sb.hiIn == null) return;
    const last = (sb.dur && sb.dur.u === 't') ? sb.entryIdx + sb.dur.v : Infinity;
    const stop = Math.min(sb.ticks.length - 1, last);
    for (let i = Math.max(sb.scanIdx, sb.entryIdx + 1); i <= stop; i++) {
        const p = sb.ticks[i].p;
        if (!sb.inTouch && (p >= sb.hiIn || p <= sb.loIn)) sb.inTouch = { i, p };
        if (!sb.outTouch && (p >= sb.hiOut || p <= sb.loOut)) sb.outTouch = { i, p };
    }
    sb.scanIdx = stop + 1;
}

function sbOnQuotes() {
    if (!hgQuotes || hgQuotes.strat !== 'stays') return;
    if (sb.mode === 'armed' || sb.mode === 'live') return;      // never disturb a running trade
    if (sb.mode === 'done') sb.ticks = [];                       // new quotes = start a fresh preview
    sb.mode = 'preview';
    sb.dec = hgQuotes.dec || sb.dec;
    sb.offIn = Number(hgQuotes.a.off); sb.offOut = Number(hgQuotes.b.off);
    sb.payIn = hgQuotes.a.q.payout; sb.askIn = hgQuotes.a.q.ask_price;
    sb.payOut = hgQuotes.b.q.payout; sb.askOut = hgQuotes.b.q.ask_price;
    sb.dur = hgQuotes.dur; sb.legs = {}; sb.net = null;
    sb.inTouch = null; sb.outTouch = null; sb.entry = null; sb.confirmed = false;
    sbUpdateUI(); sbSchedule();
}

// Called the moment both legs are sent.
function sbArm(runId, dur, q) {
    if (!q || !q.a || !q.b || !sb.ticks.length) return;
    sb.ticks = sb.ticks.slice(-10);
    sb.armIdx = sb.ticks.length - 1; sb.entryIdx = sb.armIdx;
    const base = sb.ticks[sb.armIdx].p;
    sb.runId = runId; sb.dur = dur; sb.mode = 'armed'; sb.confirmed = false; sb.entry = null;
    sb.offIn = Number(q.a.off); sb.offOut = Number(q.b.off);
    sb.hiIn = base + sb.offIn; sb.loIn = base - sb.offIn;          // provisional until Deriv reports the real barriers
    sb.hiOut = base + sb.offOut; sb.loOut = base - sb.offOut;
    sb.payIn = q.a.q.payout; sb.askIn = q.a.q.ask_price;
    sb.payOut = q.b.q.payout; sb.askOut = q.b.q.ask_price;
    sb.dec = q.dec || sb.dec;
    sb.inTouch = null; sb.outTouch = null; sb.scanIdx = sb.ticks.length;
    sb.legs = {}; sb.net = null;
    sbUpdateUI(); sbSchedule();
}

// Real barriers, entry spot and win/loss come from Deriv's contract updates.
function sbOnContract(c) {
    if (!sb.runId || !c || !c.contract_id || hgContractToRun[c.contract_id] !== sb.runId) return;
    const ty = c.contract_type;
    if (ty !== 'RANGE' && ty !== 'UPORDOWN') return;
    const leg = sb.legs[ty] || (sb.legs[ty] = {});
    const es = parseFloat(c.entry_spot), hi = parseFloat(c.high_barrier), lo = parseFloat(c.low_barrier);
    if (isFinite(es) && sb.entry == null) sb.entry = es;
    if (isFinite(hi) && isFinite(lo)) {
        const key = ty === 'RANGE' ? [sb.hiIn, sb.loIn] : [sb.hiOut, sb.loOut];
        const changed = key[0] !== hi || key[1] !== lo;
        if (ty === 'RANGE') { sb.hiIn = hi; sb.loIn = lo; sb.offIn = (hi - lo) / 2; }
        else { sb.hiOut = hi; sb.loOut = lo; sb.offOut = (hi - lo) / 2; }
        if (changed && sb.confirmed) { sb.scanIdx = sb.entryIdx + 1; sb.inTouch = null; sb.outTouch = null; sbScan(); }
    }
    if (c.is_sold || c.status === 'won' || c.status === 'lost' || c.status === 'sold') {
        const pr = parseFloat(c.profit);
        leg.done = true; leg.profit = isFinite(pr) ? pr : 0;
        leg.won = c.status === 'won' || (isFinite(pr) && pr > 0);
    }
    sbTryConfirm();
    if (sb.legs.RANGE && sb.legs.RANGE.done && sb.legs.UPORDOWN && sb.legs.UPORDOWN.done) {
        if (!sb.confirmed) { sb.entryIdx = Math.min(sb.armIdx + 1, sb.ticks.length - 1); sb.confirmed = true; sb.scanIdx = sb.entryIdx + 1; sbScan(); }
        sb.net = sb.legs.RANGE.profit + sb.legs.UPORDOWN.profit;
        sb.mode = 'done';
    }
    sbUpdateUI(); sbSchedule();
}

function sbSchedule() {
    if (sb.raf || !sbVisible()) return;
    sb.raf = requestAnimationFrame(sbDraw);
}

function sbUpdateUI() {
    if (!sbBox || !sbVisible()) return;
    const cur = sbEl('sb-badge'), T = sb.ticks, run = sbRunning();
    const ci = sbCurIdx(), now = T.length ? T[ci].p : null;
    const curr = (typeof currencyText !== 'undefined' && currencyText.textContent) || 'USD';

    // status badge
    let txt = 'PREVIEW', cls = '';
    if (sb.mode === 'preview') { txt = sb.offIn == null ? 'PRESS REFRESH QUOTES' : 'PREVIEW'; }
    else if (sb.mode === 'armed') { txt = 'ENTERING...'; cls = 'sb-warn'; }
    else if (sb.mode === 'live') {
        if (sb.outTouch) { txt = 'GOES OUTSIDE HIT'; cls = 'sb-hit'; }
        else if (sb.inTouch) { txt = 'STAYS BETWEEN BROKEN'; cls = 'sb-warn'; }
        else { txt = 'INSIDE - STAYING'; cls = 'sb-on'; }
    } else if (sb.mode === 'done') { txt = 'SETTLED'; cls = sb.net != null && sb.net >= 0 ? 'sb-on' : 'sb-hit'; }
    cur.textContent = txt; cur.className = 'sb-badge ' + cls;

    // per-leg cards
    const legTxt = (pay, ask, off, leg) => {
        if (pay == null) return '--';
        if (leg && leg.done) return `${leg.won ? 'WON' : 'LOST'} ${sbMoney(leg.profit)}`;
        return `\u00b1${sbFmt(off)} \u00b7 pays ${pay.toFixed(2)} ${curr} (+${((pay - ask) / ask * 100).toFixed(0)}%)`;
    };
    const setLeg = (id, leg, text) => {
        const el = sbEl(id); el.textContent = text;
        el.className = 'sb-leg-val' + (leg && leg.done ? (leg.won ? ' sb-won' : ' sb-lost') : '');
    };
    setLeg('sb-leg-in', sb.legs.RANGE, legTxt(sb.payIn, sb.askIn, sb.offIn, sb.legs.RANGE));
    setLeg('sb-leg-out', sb.legs.UPORDOWN, legTxt(sb.payOut, sb.askOut, sb.offOut, sb.legs.UPORDOWN));

    // barrier numbers
    let hiI = sb.hiIn, loI = sb.loIn, hiO = sb.hiOut, loO = sb.loOut;
    if (!run) {
        if (sb.offIn != null && now != null) { hiI = now + sb.offIn; loI = now - sb.offIn; hiO = now + sb.offOut; loO = now - sb.offOut; }
        else { hiI = loI = hiO = loO = null; }
    }
    sbEl('sb-s-hiout').textContent = sbFmt(hiO); sbEl('sb-s-hiin').textContent = sbFmt(hiI);
    sbEl('sb-s-loin').textContent = sbFmt(loI); sbEl('sb-s-loout').textContent = sbFmt(loO);
    sbEl('sb-s-mid-label').textContent = run ? 'Entry spot' : 'Spot';
    sbEl('sb-s-mid').textContent = run ? sbFmt(sb.entry != null ? sb.entry : (T.length ? T[sb.confirmed ? sb.entryIdx : sb.armIdx].p : null)) : sbFmt(now);
    sbEl('sb-s-cur').textContent = sbFmt(now);

    // how close price is to breaking the Stays Between barriers
    const cl = sbEl('sb-closest');
    if (hiI != null && now != null && sb.mode !== 'done') {
        const dHi = hiI - now, dLo = now - loI, d = Math.min(dHi, dLo), half = (hiI - loI) / 2 || 1;
        cl.textContent = d <= 0 ? 'Price is on or past a Stays Between barrier.'
            : `Closest Stays Between barrier: ${sbFmt(d)} away (${dHi <= dLo ? 'above' : 'below'}), ${Math.max(0, 100 - d / half * 100).toFixed(0)}% of the way there.`;
    } else cl.textContent = '';

    // result banner
    const rb = sbEl('sb-result');
    if (sb.mode !== 'done') { rb.style.display = 'none'; return; }
    const r = sb.legs.RANGE || {}, u = sb.legs.UPORDOWN || {};
    let title, sub, rc;
    if (r.won) { title = 'STAYS BETWEEN WON'; rc = 'sb-res-win'; sub = 'Price never touched either green barrier.'; }
    else if (u.won) { title = 'GOES OUTSIDE WON'; rc = 'sb-res-out'; sub = 'Price touched a red barrier during the contract.'; }
    else { title = 'BOTH LEGS LOST'; rc = 'sb-res-lose'; sub = 'Price touched a green barrier but never reached a red one (the amber gap).'; }
    const stakeTot = (sb.askIn || 0) + (sb.askOut || 0);
    rb.className = 'sb-result ' + rc;
    rb.innerHTML = `<div class="sb-res-title">${title}</div><div class="sb-res-sub">${sub}</div>` +
        `<div class="sb-res-sub">Net ${sb.net != null ? sbMoney(sb.net) : '--'}${stakeTot ? ` on ${stakeTot.toFixed(2)} ${curr} staked` : ''}</div>`;
    rb.style.display = 'block';
}

function sbDraw() {
    sb.raf = 0;
    if (!sbCtx || !sbVisible()) return;
    sbUpdateUI();
    const dpr = window.devicePixelRatio || 1;
    const cw = sbCanvas.clientWidth || 320, ch = sbCanvas.clientHeight || 250;
    if (sbCanvas.width !== Math.round(cw * dpr) || sbCanvas.height !== Math.round(ch * dpr)) {
        sbCanvas.width = Math.round(cw * dpr); sbCanvas.height = Math.round(ch * dpr);
    }
    const ctx = sbCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    const css = getComputedStyle(document.documentElement);
    const green = css.getPropertyValue('--accent-green').trim() || '#1fd8a4';
    const red = css.getPropertyValue('--accent-red').trim() || '#f2455f';
    const txt = css.getPropertyValue('--text-primary').trim() || '#f1f4fb';
    const dim = css.getPropertyValue('--text-secondary').trim() || '#9aa6c4';
    const amber = '#f5b942';
    const pad = { top: 18, right: 100, bottom: 24, left: 8 };
    const w = cw - pad.left - pad.right, h = ch - pad.top - pad.bottom;
    const T = sb.ticks;
    ctx.font = '10px "JetBrains Mono", monospace';
    if (!T.length) {
        ctx.fillStyle = dim; ctx.textAlign = 'center';
        ctx.fillText('Waiting for live ticks...', cw / 2, ch / 2);
        return;
    }
    const run = sbRunning(), iEnd = sbCurIdx(), cur = T[iEnd].p;
    const eIdx = run ? (sb.confirmed ? sb.entryIdx : sb.armIdx) : -1;

    // barriers: fixed once a trade is placed, floating around the live spot in the preview
    let hiI = null, loI = null, hiO = null, loO = null;
    if (run) { hiI = sb.hiIn; loI = sb.loIn; hiO = sb.hiOut; loO = sb.loOut; }
    else if (sb.offIn != null && sb.offOut != null) { hiI = cur + sb.offIn; loI = cur - sb.offIn; hiO = cur + sb.offOut; loO = cur - sb.offOut; }
    const haveBar = hiI != null;

    // candle mode: shares the candles' time axis (falls back to the tick axis until candles have loaded)
    const cd = hcUse('stays');
    const hcW = cd ? hcWindow(T[T.length - 1].tm, run ? T[eIdx].tm : null, run && sb.dur ? hcExpiry(sb.dur, T[eIdx].tm, T) : null) : null;

    // x axis
    let xFor, i0;
    if (cd) {
        i0 = 0; while (i0 < iEnd && T[i0].tm < hcW.t0) i0++;
        xFor = i => pad.left + w * (T[i].tm - hcW.t0) / (hcW.t1 - hcW.t0);
    } else if (!run) {
        i0 = Math.max(0, T.length - 60);
        xFor = i => pad.left + w * (1 - (T.length - 1 - i) / 59);
    } else if (!sb.dur || sb.dur.u === 't') {
        const lead = Math.min(eIdx, 8), start = eIdx - lead, span = lead + (sb.dur ? sb.dur.v : 5);
        i0 = start;
        xFor = i => pad.left + w * Math.min(1.02, (i - start) / span);
    } else {
        const tE = T[eIdx].tm, total = (hgDurSecs(sb.dur) || 60) * 1000, lead = total * 0.08;
        i0 = 0; while (i0 < eIdx && T[i0].tm < tE - lead) i0++;
        xFor = i => pad.left + w * Math.min(1.02, (T[i].tm - (tE - lead)) / (total + lead));
    }

    // y axis
    let lo = Infinity, hi = -Infinity;
    for (let i = i0; i <= iEnd; i++) { lo = Math.min(lo, T[i].p); hi = Math.max(hi, T[i].p); }
    if (haveBar) { lo = Math.min(lo, loO, loI); hi = Math.max(hi, hiO, hiI); }
    if (cd) { const cr = hcRange(hcW); if (cr) { lo = Math.min(lo, cr.lo); hi = Math.max(hi, cr.hi); } }
    const mg = (hi - lo) * 0.08 || 1; lo -= mg; hi += mg;
    const yFor = v => pad.top + h * (1 - (v - lo) / (hi - lo));
    const rightX = pad.left + w;

    // faint grid
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1; ctx.setLineDash([]);
    for (let g = 0; g <= 4; g++) { const gy = pad.top + h * g / 4; ctx.beginPath(); ctx.moveTo(pad.left, gy); ctx.lineTo(rightX, gy); ctx.stroke(); }

    if (cd) hcDraw(ctx, hcW, tm => pad.left + w * (tm - hcW.t0) / (hcW.t1 - hcW.t0), yFor, { left: pad.left, right: rightX, top: pad.top, bottom: pad.top + h, ch }, { green, red, dim });

    const eX = run ? xFor(eIdx) : pad.left;
    const zoneX = Math.max(pad.left, Math.min(eX, rightX));
    if (haveBar) {
        const inBroken = !!sb.inTouch;
        // amber gap zones (touch green but not red = both lose)
        if (hiO > hiI) {
            ctx.globalAlpha = 0.11; ctx.fillStyle = amber;
            ctx.fillRect(zoneX, yFor(hiO), rightX - zoneX, yFor(hiI) - yFor(hiO));
            ctx.fillRect(zoneX, yFor(loI), rightX - zoneX, yFor(loO) - yFor(loI));
        }
        // green Stays Between band
        ctx.globalAlpha = inBroken ? 0.05 : 0.13; ctx.fillStyle = green;
        ctx.fillRect(zoneX, yFor(hiI), rightX - zoneX, yFor(loI) - yFor(hiI));
        ctx.globalAlpha = 1;

        const line = (v, color, solid, bold) => {
            const y = yFor(v);
            ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = bold ? 2 : 1.3; ctx.setLineDash(solid ? [] : [6, 4]);
            ctx.beginPath(); ctx.moveTo(zoneX, y); ctx.lineTo(rightX, y); ctx.stroke(); ctx.restore();
        };
        const hitIn = sb.inTouch && !sb.outTouch;
        line(hiI, hitIn ? amber : green, !!sb.inTouch, !!sb.inTouch);
        line(loI, hitIn ? amber : green, !!sb.inTouch, !!sb.inTouch);
        line(hiO, red, !!sb.outTouch, !!sb.outTouch);
        line(loO, red, !!sb.outTouch, !!sb.outTouch);
    }

    // entry marker (vertical line)
    if (run) {
        ctx.save(); ctx.strokeStyle = dim; ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
        ctx.beginPath(); ctx.moveTo(eX, pad.top - 4); ctx.lineTo(eX, pad.top + h); ctx.stroke(); ctx.restore();
        ctx.fillStyle = dim; ctx.textAlign = 'center'; ctx.fillText('Entry', eX, cd ? 10 : ch - 8);
        ctx.textAlign = 'right'; ctx.fillText(sb.dur && sb.dur.u === 't' ? `${sb.dur.v} ticks` : 'Expiry', rightX, cd ? 10 : ch - 8);
    }

    // price path: dim before entry, bright after
    const path = (from, to, color, lw, alpha) => {
        if (to <= from) return;
        ctx.beginPath();
        for (let i = from; i <= to; i++) { const x = xFor(i), y = yFor(T[i].p); if (i === from) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
        ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.globalAlpha = alpha; ctx.lineJoin = 'round'; ctx.setLineDash([]); ctx.stroke(); ctx.globalAlpha = 1;
    };
    if (cd) { if (run) path(Math.max(i0, eIdx), iEnd, txt, 1.6, 1); }
    else {
        if (run && eIdx > i0) path(i0, Math.min(eIdx, iEnd), dim, 1.5, 0.75);
        path(run ? Math.max(i0, eIdx) : i0, iEnd, txt, 2, 1);
    }

    // entry dot
    if (run && eIdx <= iEnd) {
        const ep = sb.entry != null ? sb.entry : T[eIdx].p;
        ctx.beginPath(); ctx.arc(eX, yFor(ep), 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#10151f'; ctx.fill(); ctx.strokeStyle = txt; ctx.lineWidth = 2; ctx.stroke();
    }
    // touch markers
    if (sb.inTouch && sb.inTouch.i <= iEnd) {
        const x = xFor(sb.inTouch.i), y = yFor(sb.inTouch.p);
        ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 6, y); ctx.lineTo(x, y + 6); ctx.lineTo(x - 6, y); ctx.closePath();
        ctx.fillStyle = amber; ctx.fill();
    }
    if (sb.outTouch && sb.outTouch.i <= iEnd) {
        const x = xFor(sb.outTouch.i), y = yFor(sb.outTouch.p);
        ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.fillStyle = red; ctx.fill(); ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fillStyle = red; ctx.fill();
    }
    // current / exit dot
    const cx = xFor(iEnd), cy = yFor(cur);
    const dotColor = sb.outTouch ? red : sb.inTouch ? amber : green;
    ctx.globalAlpha = 0.28; ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.fillStyle = dotColor; ctx.fill(); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fillStyle = txt; ctx.fill();
    if (sb.mode === 'done') { ctx.fillStyle = dim; ctx.textAlign = 'center'; ctx.fillText('Exit', Math.min(cx, rightX - 12), cy - 14); }

    // right-hand price tags (nudged apart so they never overlap)
    const tags = [];
    if (haveBar) {
        tags.push({ y: yFor(hiO), t: 'OUT ' + sbFmt(hiO), c: red }, { y: yFor(hiI), t: 'IN  ' + sbFmt(hiI), c: green },
                  { y: yFor(loI), t: 'IN  ' + sbFmt(loI), c: green }, { y: yFor(loO), t: 'OUT ' + sbFmt(loO), c: red });
    }
    tags.push({ y: cy, t: sbFmt(cur), c: txt, now: true });
    tags.sort((a, b) => a.y - b.y);
    for (let k = 1; k < tags.length; k++) if (tags[k].y - tags[k - 1].y < 13) tags[k].y = tags[k - 1].y + 13;
    ctx.textAlign = 'left';
    tags.forEach(tg => {
        if (tg.now) {
            ctx.fillStyle = txt; ctx.fillRect(rightX + 4, tg.y - 8, pad.right - 8, 15);
            ctx.fillStyle = '#10151f'; ctx.fillText(tg.t, rightX + 8, tg.y + 3);
        } else { ctx.fillStyle = tg.c; ctx.fillText(tg.t, rightX + 6, tg.y + 3); }
    });

    if (!haveBar) {
        ctx.fillStyle = dim; ctx.textAlign = 'left';
        ctx.fillText('Press "Refresh quotes" to place the barriers on the chart.', pad.left + 4, pad.top + 4);
    } else if (run && sb.dur && sb.dur.u === 't') {
        const seen = Math.max(0, Math.min(sb.dur.v, iEnd - eIdx));
        ctx.fillStyle = dim; ctx.textAlign = 'left'; ctx.fillText(`Tick ${seen} / ${sb.dur.v}`, pad.left + 4, pad.top + 4);
    }
}
window.addEventListener('resize', sbSchedule);

// =====================================================================================================
// HEDGE VISUALS - live charts for every hedge strategy except Stays Between (which has its own chart above)
// and the Over/Under digit hedge. Touch, No Touch, Ends Between/Outside, Only Ups/Downs, High/Low Tick,
// Asian, Reset and Vanilla each draw what actually decides the win: barriers and touch points, the exit
// zone, tick-by-tick direction, the numbered ticks, the running average, the reset barrier, or the payoff curve.
// =====================================================================================================
const HV_STRATS = ['touch', 'notouch', 'endsbetween', 'updown', 'hilotick', 'asian', 'reset', 'vanilla'];
const hvBox = document.getElementById('hg-hv-visual');
const hvCanvas = document.getElementById('hv-canvas');
const hvCtx = hvCanvas ? hvCanvas.getContext('2d') : null;
const hvEl = id => document.getElementById(id);
const hv = { mode: 'preview', symbol: null, ticks: [], dec: 2, key: null, q: null, runId: null, dur: null, armIdx: 0, entryIdx: 0,
    entry: null, confirmed: false, legs: { a: null, b: null }, fixed: { a: {}, b: {} }, net: null, raf: 0, variant: 0, sel: { a: 1, b: 1 }, seen: [] };

const HV_TEXT = {
    touch: { title: 'Touch / Touch', key: [['in', 'Touch upper wins if price reaches the green line at any moment'], ['out', 'Touch lower wins if price reaches the red line at any moment'], ['gap', 'Both win if price reaches both lines; both lose if it reaches neither']] },
    notouch: { title: 'No Touch / No Touch', key: [['in', 'No Touch upper wins if price never reaches the green line'], ['out', 'No Touch lower wins if price never reaches the red line'], ['gap', 'Both win if price stays inside; one line touched breaks that leg']] },
    endsbetween: { title: 'Ends Between / Ends Outside', key: [['in', 'Ends Between wins if the FINAL tick lands inside the green lines'], ['out', 'Ends Outside wins if the FINAL tick lands beyond a red line'], ['gap', 'Amber zone: final tick between green and red and both lose. Touching lines mid-trade does not matter']] },
    updown: { title: 'Only Ups / Only Downs', key: [['in', 'Only Ups wins if EVERY tick is higher than the one before'], ['out', 'Only Downs wins if EVERY tick is lower than the one before'], ['gap', 'A flat or mixed tick ends the chance for that leg; mixed moves make both lose']] },
    hilotick: { title: 'High Tick / Low Tick', key: [['in', 'High Tick wins if your chosen tick is the highest of the 5'], ['out', 'Low Tick wins if your chosen tick is the lowest of the 5'], ['gap', 'Numbers under the dots are the tick positions 1 to 5']] },
    asian: { title: 'Asian Up / Asian Down', key: [['in', 'Asian Up wins if the exit tick finishes above the average of all ticks'], ['out', 'Asian Down wins if the exit tick finishes below that average'], ['gap', 'Dashed amber line is the running average; green/red shading shows which side price is on']] },
    reset: { title: 'Reset Call / Reset Put', key: [['in', 'Reset Call wins if the exit is above its barrier (lowered at the reset if price is below the entry then)'], ['out', 'Reset Put wins if the exit is below its barrier (raised at the reset if price is above the entry then)'], ['gap', 'Vertical line marks the reset moment (about half way through the contract)']] },
    vanilla: { title: 'Vanilla Straddle (Long Call + Long Put)', key: [['in', 'Green area: price finishes far enough from the strike to beat the premium'], ['out', 'Red area: the premium is partly or fully lost (worst case at the strike)'], ['gap', 'Both legs are bought at the same strike; you profit from a big move either way']] }
};

const hvKeyNow = () => (hv.mode === 'armed' || hv.mode === 'live' || hv.mode === 'done') && hv.key ? hv.key : hgStrategySelect.value;
const hvVisible = () => !!hvBox && HV_STRATS.includes(hgStrategySelect.value);
const hvRunning = () => hv.mode === 'armed' || hv.mode === 'live';
const hvFmt = v => (v == null || !isFinite(v)) ? '--' : v.toFixed(hv.dec);
const hvMoney = v => (v >= 0 ? '+' : '-') + Math.abs(v).toFixed(2);
const hvEntryIdx = () => hv.confirmed ? hv.entryIdx : Math.min(hv.armIdx + 1, Math.max(0, hv.ticks.length - 1));

function hvApplyVisibility() {
    if (!hvBox) return;
    const on = hvVisible();
    hvBox.style.display = on ? 'block' : 'none';
    if (!hvRunning() && hv.mode !== 'done') { hv.q = null; hv.mode = 'preview'; }
    else if (hv.mode === 'done' && hv.key !== hgStrategySelect.value) { hv.mode = 'preview'; hv.q = null; hv.legs = { a: null, b: null }; hv.net = null; }
    if (on) { hvUpdateUI(); hvSchedule(); }
}

function hvOnTick() {
    const p = parseFloat(liveTickValue.textContent);
    if (!isFinite(p)) return;
    const sym = marketDropdown.value;
    if (hv.symbol !== sym && (hv.mode === 'preview' || hv.mode === 'done')) { hv.symbol = sym; hv.ticks = []; hv.mode = 'preview'; hv.q = null; hv.legs = { a: null, b: null }; hv.net = null; }
    const shown = (liveTickValue.textContent.split('.')[1] || '').length;
    hv.dec = Math.max(getSymbolDecimals(sym), shown);
    if (hv.mode === 'done') return;
    hv.ticks.push({ p, tm: Date.now() });
    if (hv.mode === 'preview' && hv.ticks.length > 80) hv.ticks.shift();
    if (hv.mode === 'armed') hvTryConfirm();
    if (hvVisible()) hvSchedule();
}

function hvOnQuotes() {
    if (!hgQuotes || !HV_STRATS.includes(hgQuotes.strat)) return;
    if (hvRunning()) return;
    if (hv.mode === 'done') hv.ticks = [];
    hv.mode = 'preview'; hv.key = hgQuotes.strat; hv.q = hgQuotes; hv.dec = hgQuotes.dec || hv.dec; hv.dur = hgQuotes.dur;
    hv.legs = { a: null, b: null }; hv.net = null; hv.entry = null; hv.confirmed = false; hv.fixed = { a: {}, b: {} }; hv.variant = 0; hv.seen = [];
    hvUpdateUI(); hvSchedule();
}

function hvArm(runId, dur, q) {
    if (!q || !HV_STRATS.includes(q.strat) || !hv.ticks.length) return;
    hv.ticks = hv.ticks.slice(-10);
    hv.armIdx = hv.ticks.length - 1; hv.entryIdx = hv.armIdx;
    hv.runId = runId; hv.dur = dur; hv.key = q.strat; hv.q = q; hv.mode = 'armed'; hv.confirmed = false; hv.entry = null;
    hv.dec = q.dec || hv.dec; hv.legs = { a: null, b: null }; hv.net = null; hv.fixed = { a: {}, b: {} }; hv.variant = 0; hv.seen = [];
    hv.sel = q.strat === 'hilotick' ? { a: hgSelTick(HG_STRATS.hilotick.a), b: hgSelTick(HG_STRATS.hilotick.b) } : { a: 1, b: 1 };
    hv.vstrike = q.strat === 'vanilla' ? (parseFloat(hgVanillaStrike()) || 0) : 0;
    hvUpdateUI(); hvSchedule();
}

function hvTryConfirm() {
    if (hv.confirmed || hv.entry == null) return;
    const n = hv.ticks.length;
    let idx = -1;
    for (let i = hv.armIdx + 1; i < n; i++) if (Math.abs(hv.ticks[i].p - hv.entry) < 1e-7 * Math.max(1, Math.abs(hv.entry))) { idx = i; break; }
    if (idx < 0 && n > hv.armIdx + 3) idx = hv.armIdx + 1;
    if (idx < 0) return;
    hv.entryIdx = idx; hv.confirmed = true; hv.mode = 'live';
}

function hvLegKey(c) {
    const st = HG_STRATS[hv.key];
    if (!st) return null;
    if (st.a.type !== st.b.type) return c.contract_type === st.a.type ? 'a' : (c.contract_type === st.b.type ? 'b' : null);
    if (c.contract_type !== st.a.type) return null;
    const raw = String(c.barrier == null ? '' : c.barrier);
    if (/^[+-]/.test(raw)) return raw[0] === '+' ? 'a' : 'b';
    const bar = parseFloat(raw), es = parseFloat(c.entry_spot);
    const ref = isFinite(es) ? es : (hv.ticks[hv.armIdx] ? hv.ticks[hv.armIdx].p : NaN);
    if (isFinite(bar) && isFinite(ref)) return bar > ref ? 'a' : 'b';
    if (!hv.seen.includes(c.contract_id)) hv.seen.push(c.contract_id);
    return hv.seen.indexOf(c.contract_id) === 0 ? 'a' : 'b';
}

function hvOnContract(c) {
    if (!hv.runId || !c || !c.contract_id || hgContractToRun[c.contract_id] !== hv.runId || !HV_STRATS.includes(hv.key)) return;
    const k = hvLegKey(c);
    if (!k) return;
    const leg = hv.legs[k] || (hv.legs[k] = {});
    const es = parseFloat(c.entry_spot), hi = parseFloat(c.high_barrier), lo = parseFloat(c.low_barrier), bar = parseFloat(c.barrier);
    if (isFinite(es) && hv.entry == null) hv.entry = es;
    if (isFinite(hi) && isFinite(lo)) { hv.fixed[k].hi = hi; hv.fixed[k].lo = lo; }
    else if (isFinite(bar) && !/^[+-]/.test(String(c.barrier))) hv.fixed[k].bar = bar;
    if (c.is_sold || c.status === 'won' || c.status === 'lost' || c.status === 'sold') {
        const pr = parseFloat(c.profit);
        leg.done = true; leg.profit = isFinite(pr) ? pr : 0;
        leg.won = c.status === 'won' || (isFinite(pr) && pr > 0);
        const xs = parseFloat(c.exit_spot != null ? c.exit_spot : c.exit_tick);
        if (isFinite(xs)) hv.exitSpot = xs;
    }
    hvTryConfirm();
    if (hv.legs.a && hv.legs.a.done && hv.legs.b && hv.legs.b.done) {
        if (!hv.confirmed) { hv.entryIdx = Math.min(hv.armIdx + 1, hv.ticks.length - 1); hv.confirmed = true; }
        hv.net = hv.legs.a.profit + hv.legs.b.profit;
        hv.mode = 'done';
        // Tick numbering can differ by one from what we assumed: keep the reading that agrees with the real results.
        if (hv.key !== 'vanilla') {
            for (const v of [0, 1]) {
                const r = hvCompute(v);
                if (r.aWon !== null && r.bWon !== null && r.aWon === hv.legs.a.won && r.bWon === hv.legs.b.won) { hv.variant = v; break; }
            }
        }
    }
    hvUpdateUI(); hvSchedule();
}

function hvSchedule() { if (hv.raf || !hvVisible()) return; hv.raf = requestAnimationFrame(hvDraw); }

// ---- levels and outcomes ----
function hvOff(leg) { return hv.q && hv.q[leg] && hv.q[leg].off != null ? Number(hv.q[leg].off) : null; }
function hvLevels(key, ref) {
    const oa = hvOff('a'), ob = hvOff('b'), fx = hv.fixed, L = {};
    if (key === 'touch' || key === 'notouch') {
        L.hi = fx.a.bar != null ? fx.a.bar : (oa != null ? ref + oa : null);
        L.lo = fx.b.bar != null ? fx.b.bar : (ob != null ? ref - ob : null);
    } else if (key === 'endsbetween') {
        L.hiI = fx.a.hi != null ? fx.a.hi : (oa != null ? ref + oa : null);
        L.loI = fx.a.lo != null ? fx.a.lo : (oa != null ? ref - oa : null);
        L.hiO = fx.b.hi != null ? fx.b.hi : (ob != null ? ref + ob : null);
        L.loO = fx.b.lo != null ? fx.b.lo : (ob != null ? ref - ob : null);
    }
    return L;
}
// Works out where every leg stands from the ticks seen so far. variant shifts the assumed tick numbering by one.
function hvCompute(variant) {
    const key = hvKeyNow(), T = hv.ticks, n1 = T.length - 1;
    const r = { key, aWon: null, bWon: null, complete: false, e: n1, end: n1 };
    if (n1 < 0) return r;
    const run = hv.mode !== 'preview';
    const e = run ? hvEntryIdx() : n1;
    const isTick = !!(hv.dur && hv.dur.u === 't');
    const last = isTick ? e + hv.dur.v - 1 + variant : n1;
    const end = Math.min(n1, last);
    r.e = e; r.end = end; r.last = last;
    r.complete = run && (isTick ? n1 >= last : hv.mode === 'done');
    if (!run) return r;
    const ref = hv.entry != null ? hv.entry : T[e].p;
    r.ref = ref; r.exit = T[end].p;
    const lv = hvLevels(key, ref); r.lv = lv;
    if (key === 'touch' || key === 'notouch') {
        r.tA = -1; r.tB = -1;
        for (let i = e + 1; i <= end; i++) {
            if (r.tA < 0 && lv.hi != null && T[i].p >= lv.hi) r.tA = i;
            if (r.tB < 0 && lv.lo != null && T[i].p <= lv.lo) r.tB = i;
        }
        if (key === 'touch') { r.aWon = r.tA >= 0 ? true : (r.complete ? false : null); r.bWon = r.tB >= 0 ? true : (r.complete ? false : null); }
        else { r.aWon = r.tA >= 0 ? false : (r.complete ? true : null); r.bWon = r.tB >= 0 ? false : (r.complete ? true : null); }
    } else if (key === 'endsbetween') {
        const x = r.exit;
        r.inside = lv.hiI != null && x > lv.loI && x < lv.hiI;
        r.outside = lv.hiO != null && (x >= lv.hiO || x <= lv.loO);
        if (r.complete) { r.aWon = r.inside; r.bWon = r.outside; }
    } else if (key === 'updown') {
        r.bu = -1; r.bd = -1;
        for (let i = e + 1; i <= end; i++) {
            if (r.bu < 0 && !(T[i].p > T[i - 1].p)) r.bu = i;
            if (r.bd < 0 && !(T[i].p < T[i - 1].p)) r.bd = i;
        }
        r.aWon = r.bu >= 0 ? false : (r.complete ? true : null);
        r.bWon = r.bd >= 0 ? false : (r.complete ? true : null);
    } else if (key === 'hilotick') {
        const s = e + variant; r.s = s;
        r.have = Math.max(0, Math.min(n1, s + 4) - s + 1);
        let hi = -1, lo = -1;
        for (let i = s; i <= Math.min(n1, s + 4); i++) { if (hi < 0 || T[i].p > T[hi].p) hi = i; if (lo < 0 || T[i].p < T[lo].p) lo = i; }
        r.hiIdx = hi; r.loIdx = lo;
        const done5 = n1 >= s + 4;
        r.complete = done5 || hv.mode === 'done';
        if (r.complete && hi >= 0) { r.aWon = hi === s + hv.sel.a - 1; r.bWon = lo === s + hv.sel.b - 1; }
    } else if (key === 'asian') {
        let sum = 0; r.avgs = [];
        for (let i = e; i <= end; i++) { sum += T[i].p; r.avgs.push(sum / (i - e + 1)); }
        r.avg = r.avgs[r.avgs.length - 1];
        if (r.complete) { r.aWon = r.exit > r.avg; r.bWon = r.exit < r.avg; }
    } else if (key === 'reset') {
        const N = hv.dur && hv.dur.u === 't' ? hv.dur.v : 5;
        r.B0 = ref; r.ri = e + Math.floor((N - 1 + variant) / 2);
        const rp = r.ri <= end ? T[r.ri].p : null;
        r.rp = rp;
        r.callBar = rp != null && rp < ref ? rp : ref;
        r.putBar = rp != null && rp > ref ? rp : ref;
        if (r.complete) { r.aWon = r.exit > r.callBar; r.bWon = r.exit < r.putBar; }
    }
    return r;
}

// ---- panel text ----
function hvUpdateUI() {
    if (!hvBox || !hvVisible()) return;
    const key = hvKeyNow(), info = HV_TEXT[key], st = HG_STRATS[key];
    if (!info || !st) return;
    hvEl('hv-title').textContent = info.title;
    hvEl('hv-key').innerHTML = info.key.map(([c, t]) => `<span class="sb-key-item"><i class="sb-dot sb-dot-${c}"></i>${t}</span>`).join('');
    hvEl('hv-leg-a-name').textContent = st.a.label; hvEl('hv-leg-b-name').textContent = st.b.label;
    const T = hv.ticks, run = hv.mode !== 'preview', now = T.length ? T[T.length - 1].p : null;
    const curr = (typeof currencyText !== 'undefined' && currencyText.textContent) || 'USD';
    const r = hvCompute(hv.variant);

    // badge
    let txt = 'PREVIEW', cls = '';
    if (hv.mode === 'armed') { txt = 'ENTERING...'; cls = 'sb-warn'; }
    else if (hv.mode === 'live') { txt = 'LIVE'; cls = 'sb-on'; }
    else if (hv.mode === 'done') { txt = 'SETTLED'; cls = hv.net != null && hv.net >= 0 ? 'sb-on' : 'sb-hit'; }
    const cur = hvEl('hv-badge'); cur.textContent = txt; cur.className = 'sb-badge ' + cls;

    // leg cards
    const q = hv.q;
    const legTxt = (k) => {
        const leg = hv.legs[k];
        if (leg && leg.done) return `${leg.won ? 'WON' : 'LOST'} ${hvMoney(leg.profit)}`;
        let live = '';
        if (r.aWon !== undefined && run) { const w = k === 'a' ? r.aWon : r.bWon; if (w === true) live = ' | currently winning'; else if (w === false) live = ' | currently lost'; }
        if (!q || !q[k] || !q[k].q) return '--';
        const pay = q[k].q.payout, ask = q[k].q.ask_price;
        if (key === 'vanilla') return `premium ${ask.toFixed(2)} ${curr}${q[k].npc ? ` | ${q[k].npc}/pt` : ''}`;
        const off = hvOff(k);
        return `${off != null ? '\u00b1' + hvFmt(off) + ' \u00b7 ' : ''}pays ${pay.toFixed(2)} ${curr} (+${((pay - ask) / ask * 100).toFixed(0)}%)${live}`;
    };
    [['a', 'hv-leg-a'], ['b', 'hv-leg-b']].forEach(([k, id]) => {
        const el = hvEl(id), leg = hv.legs[k];
        el.textContent = legTxt(k);
        el.className = 'sb-leg-val' + (leg && leg.done ? (leg.won ? ' sb-won' : ' sb-lost') : '');
    });

    // stats grid (6 cells) and note
    const ref = r.ref != null ? r.ref : now, lv = r.lv || hvLevels(key, now), cells = [], noteBits = [];
    const dist = (a, b) => (a == null || b == null ? '--' : hvFmt(Math.abs(a - b)));
    if (key === 'touch' || key === 'notouch') {
        lv.hi = lv.hi != null ? lv.hi : (now != null && hvOff('a') != null ? now + hvOff('a') : null);
        lv.lo = lv.lo != null ? lv.lo : (now != null && hvOff('b') != null ? now - hvOff('b') : null);
        cells.push(['Upper barrier', hvFmt(lv.hi)], [run ? 'Entry spot' : 'Spot', hvFmt(run ? ref : now)], ['Lower barrier', hvFmt(lv.lo)],
            ['To upper', dist(lv.hi, now)], ['Now', hvFmt(now)], ['To lower', dist(now, lv.lo)]);
        if (run && r.tA >= 0) noteBits.push('Upper barrier was touched.');
        if (run && r.tB >= 0) noteBits.push('Lower barrier was touched.');
    } else if (key === 'endsbetween') {
        const L2 = hvLevels(key, run ? ref : now);
        cells.push(['Outer high', hvFmt(L2.hiO)], ['Inner high', hvFmt(L2.hiI)], [run ? 'Entry spot' : 'Spot', hvFmt(run ? ref : now)],
            ['Inner low', hvFmt(L2.loI)], ['Outer low', hvFmt(L2.loO)], ['Now', hvFmt(now)]);
        if (run && now != null && L2.hiI != null) {
            const x = r.exit != null ? r.exit : now;
            noteBits.push(x > L2.loI && x < L2.hiI ? 'If it ended now: Ends Between would win.' : (x >= L2.hiO || x <= L2.loO) ? 'If it ended now: Ends Outside would win.' : 'If it ended now: both lose (amber gap).');
        }
    } else if (key === 'updown') {
        let ups = 0, downs = 0, flats = 0;
        if (run) for (let i = r.e + 1; i <= r.end; i++) { if (T[i].p > T[i - 1].p) ups++; else if (T[i].p < T[i - 1].p) downs++; else flats++; }
        cells.push(['Ticks counted', String(run ? Math.max(0, r.end - r.e) : 0)], ['Up moves', String(ups)], ['Down moves', String(downs)],
            ['Only Ups', run ? (r.bu >= 0 ? 'broken' : 'alive') : '--'], ['Only Downs', run ? (r.bd >= 0 ? 'broken' : 'alive') : '--'], ['Now', hvFmt(now)]);
        if (run && flats) noteBits.push('A flat tick breaks both legs.');
    } else if (key === 'hilotick') {
        const sa = run ? hv.sel.a : hgSelTick(HG_STRATS.hilotick.a), sb2 = run ? hv.sel.b : hgSelTick(HG_STRATS.hilotick.b);
        cells.push(['High pick', `tick ${sa}`], ['Low pick', `tick ${sb2}`], ['Ticks seen', run ? `${Math.min(5, r.have || 0)}/5` : '--'],
            ['Highest so far', run && r.hiIdx >= 0 ? `tick ${r.hiIdx - r.s + 1}` : '--'], ['Lowest so far', run && r.loIdx >= 0 ? `tick ${r.loIdx - r.s + 1}` : '--'], ['Now', hvFmt(now)]);
    } else if (key === 'asian') {
        cells.push(['Average so far', run ? hvFmt(r.avg) : '--'], ['Now', hvFmt(now)], ['Gap to average', run && r.avg != null ? hvMoney(now - r.avg).replace(/(\d+\.\d+)/, m => Number(m).toFixed(hv.dec)) : '--'],
            [run ? 'Entry spot' : 'Spot', hvFmt(run ? ref : now)], ['Ticks counted', run ? String(r.end - r.e + 1) : '0'], ['Leaning', run && r.avg != null ? (now > r.avg ? 'Asian Up' : now < r.avg ? 'Asian Down' : 'level') : '--']);
    } else if (key === 'reset') {
        cells.push([run ? 'Entry barrier' : 'Spot', hvFmt(run ? ref : now)], ['Reset tick', run && r.ri != null ? `#${r.ri - r.e + 1}` : '--'], ['Reset spot', run && r.rp != null ? hvFmt(r.rp) : 'not yet'],
            ['Call barrier', run ? hvFmt(r.callBar) : '--'], ['Put barrier', run ? hvFmt(r.putBar) : '--'], ['Now', hvFmt(now)]);
    } else if (key === 'vanilla') {
        const v = hvVanilla();
        cells.push(['Strike', hvFmt(v.K)], ['Break-even up', hvFmt(v.beUp)], ['Break-even down', hvFmt(v.beDn)],
            ['Premium (max loss)', v.prem != null ? `${v.prem.toFixed(2)} ${curr}` : '--'], ['Now', hvFmt(now)], ['If it ended now', v.nowPL != null ? hvMoney(v.nowPL) : '--']);
        if (v.beUp != null) noteBits.push(`Needs a finish above ${hvFmt(v.beUp)} or below ${hvFmt(v.beDn)} to profit; the most you can lose is the premium.`);
    }
    for (let i = 0; i < 6; i++) {
        const c = cells[i] || ['', ''];
        hvEl(`hv-s${i + 1}-l`).textContent = c[0]; hvEl(`hv-s${i + 1}-v`).textContent = c[1];
    }
    hvEl('hv-note').textContent = noteBits.join(' ');

    // result banner
    const rb = hvEl('hv-result');
    if (hv.mode !== 'done') { rb.style.display = 'none'; return; }
    const a = hv.legs.a || {}, b = hv.legs.b || {};
    let title, sub, rc;
    if (a.won && b.won) { title = 'BOTH LEGS WON'; rc = 'sb-res-win'; sub = `${st.a.label} and ${st.b.label} both paid.`; }
    else if (a.won) { title = `${st.a.label.toUpperCase()} WON`; rc = 'sb-res-win'; sub = `${st.b.label} lost.`; }
    else if (b.won) { title = `${st.b.label.toUpperCase()} WON`; rc = 'sb-res-out'; sub = `${st.a.label} lost.`; }
    else { title = 'BOTH LEGS LOST'; rc = 'sb-res-lose'; sub = 'Neither condition was met.'; }
    const stakeTot = hv.q ? hv.q.a.q.ask_price + hv.q.b.q.ask_price : 0;
    rb.className = 'sb-result ' + rc;
    rb.innerHTML = `<div class="sb-res-title">${title}</div><div class="sb-res-sub">${sub}</div><div class="sb-res-sub">Net ${hv.net != null ? hvMoney(hv.net) : '--'}${stakeTot ? ` on ${stakeTot.toFixed(2)} ${curr} staked` : ''}</div>`;
    rb.style.display = 'block';
}

// ---- vanilla payoff numbers ----
function hvVanilla() {
    const q = hv.q, T = hv.ticks, now = T.length ? T[T.length - 1].p : null;
    const out = { K: null, prem: null, nA: null, nB: null, beUp: null, beDn: null, nowPL: null };
    if (!q || !q.a || !q.b || !q.a.q || !q.b.q) return out;
    out.nA = Number(q.a.npc) || null; out.nB = Number(q.b.npc) || null;
    out.prem = q.a.q.ask_price + q.b.q.ask_price;
    const run = hv.mode !== 'preview';
    const ref = run ? (hv.entry != null ? hv.entry : (T[hvEntryIdx()] ? T[hvEntryIdx()].p : now)) : now;
    const off = run ? (hv.vstrike || 0) : (parseFloat(hgVanillaStrike()) || 0);
    out.K = hv.fixed.a.bar != null ? hv.fixed.a.bar : (ref != null ? ref + off : null);
    if (out.K != null && out.nA && out.nB) {
        out.beUp = out.K + out.prem / out.nA; out.beDn = out.K - out.prem / out.nB;
        out.pl = x => out.nA * Math.max(0, x - out.K) + out.nB * Math.max(0, out.K - x) - out.prem;
        const x = hv.mode === 'done' && hv.exitSpot != null ? hv.exitSpot : now;
        if (x != null) out.nowPL = out.pl(x);
    }
    return out;
}

// ---- drawing ----
function hvDraw() {
    hv.raf = 0;
    if (!hvCtx || !hvVisible()) return;
    hvUpdateUI();
    const dpr = window.devicePixelRatio || 1;
    const cw = hvCanvas.clientWidth || 320, ch = hvCanvas.clientHeight || 250;
    if (hvCanvas.width !== Math.round(cw * dpr) || hvCanvas.height !== Math.round(ch * dpr)) { hvCanvas.width = Math.round(cw * dpr); hvCanvas.height = Math.round(ch * dpr); }
    const ctx = hvCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    const css = getComputedStyle(document.documentElement);
    const C = { green: css.getPropertyValue('--accent-green').trim() || '#1fd8a4', red: css.getPropertyValue('--accent-red').trim() || '#f2455f',
        txt: css.getPropertyValue('--text-primary').trim() || '#f1f4fb', dim: css.getPropertyValue('--text-secondary').trim() || '#9aa6c4', amber: '#f5b942', blue: '#60a5fa' };
    const key = hvKeyNow();
    if (key === 'vanilla') return hvDrawVanilla(ctx, cw, ch, C);
    const T = hv.ticks;
    ctx.font = '10px monospace'; ctx.textBaseline = 'middle';
    if (!T.length) { ctx.fillStyle = C.dim; ctx.textAlign = 'center'; ctx.fillText('Waiting for ticks...', cw / 2, ch / 2); return; }

    const n1 = T.length - 1, run = hv.mode !== 'preview';
    const r = hvCompute(hv.variant);
    const e = r.e;
    const cd = hcUse(key);
    const hcW = cd ? hcWindow(T[n1].tm, run ? T[Math.min(e, n1)].tm : null, run && hv.dur ? hcExpiry(hv.dur, T[Math.min(e, n1)].tm, T) : null) : null;
    let i0, i1;
    if (run) {
        i0 = Math.max(0, hv.armIdx - 6);
        const isTick = hv.dur && hv.dur.u === 't';
        i1 = isTick ? (r.complete ? Math.min(n1, r.last + 3) : r.last + 1) : n1 + 3;   // stop the window at the exit tick
    } else { i0 = Math.max(0, n1 - 59); i1 = n1 + 3; }
    if (i1 - i0 < 8) i1 = i0 + 8;
    const nEnd = cd ? n1 : Math.min(n1, Math.floor(i1));      // last tick that fits in the window
    if (cd) { i0 = 0; while (i0 < nEnd && T[i0].tm < hcW.t0) i0++; }

    // level lines for this strategy
    const ref = run ? (r.ref != null ? r.ref : T[e].p) : T[n1].p;
    const lv = hvLevels(key, ref);
    const extra = [];
    ['hi', 'lo', 'hiI', 'loI', 'hiO', 'loO'].forEach(k => { if (lv[k] != null) extra.push(lv[k]); });
    if (key === 'reset' && run) { extra.push(r.callBar, r.putBar, r.B0); }
    if (key === 'asian' && run && r.avg != null) extra.push(r.avg);
    let lo = Infinity, hi = -Infinity;
    for (let i = i0; i <= nEnd; i++) { lo = Math.min(lo, T[i].p); hi = Math.max(hi, T[i].p); }
    if (cd) { const cr = hcRange(hcW); if (cr) { lo = Math.min(lo, cr.lo); hi = Math.max(hi, cr.hi); } }
    extra.forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); });
    const pad = (hi - lo) * 0.1 || Math.abs(hi) * 1e-4 || 1; lo -= pad; hi += pad;
    const Lm = 6, Rm = 84, Tm = 14, Bm = 22, W = cw - Lm - Rm, H = ch - Tm - Bm;
    const tmOf = i => i > n1 ? T[n1].tm + (i - n1) * hcTickMs(T) : i < 0 ? T[0].tm + i * hcTickMs(T) : T[i].tm;
    const X = cd ? (i => Lm + (tmOf(i) - hcW.t0) / (hcW.t1 - hcW.t0) * W) : (i => Lm + (i - i0) / (i1 - i0) * W);
    const Y = p => Tm + (hi - p) / (hi - lo) * H;
    const clampY = y => Math.min(Tm + H, Math.max(Tm, y));

    // grid
    ctx.strokeStyle = 'rgba(128,128,128,0.14)'; ctx.lineWidth = 1;
    for (let g = 0; g <= 4; g++) { const y = Tm + H * g / 4; ctx.beginPath(); ctx.moveTo(Lm, y); ctx.lineTo(Lm + W, y); ctx.stroke(); }
    if (cd) hcDraw(ctx, hcW, tm => Lm + (tm - hcW.t0) / (hcW.t1 - hcW.t0) * W, Y, { left: Lm, right: Lm + W, top: Tm, bottom: Tm + H, ch }, { green: C.green, red: C.red, dim: C.dim });
    const zone = (a, b, col, al) => { if (a == null || b == null) return; const y1 = clampY(Y(Math.max(a, b))), y2 = clampY(Y(Math.min(a, b))); ctx.globalAlpha = al; ctx.fillStyle = col; ctx.fillRect(Lm, y1, W, y2 - y1); ctx.globalAlpha = 1; };
    const labels = [];
    const hline = (v, col, label, dash, x0, x1) => {
        if (v == null) return; const y = Y(v);
        if (y < Tm - 2 || y > Tm + H + 2) {                       // level is off the chart: say which way
            if (label) labels.push({ y: y < Tm ? Tm + 6 : Tm + H - 6, col, t1: (y < Tm ? '\u25b2 ' : '\u25bc ') + label, t2: hvFmt(v) });
            return;
        }
        ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.setLineDash(dash ? [5, 4] : []);
        ctx.beginPath(); ctx.moveTo(x0 != null ? x0 : Lm, y); ctx.lineTo(x1 != null ? x1 : Lm + W, y); ctx.stroke(); ctx.setLineDash([]);
        if (label) labels.push({ y, col, t1: label, t2: hvFmt(v) });
    };
    const flushLabels = () => {          // right-hand labels, pushed apart so close levels never overprint each other
        labels.sort((a, b) => a.y - b.y);
        let prev = -99;
        labels.forEach(l => { l.ly = Math.max(l.y, prev + 24); prev = l.ly; });
        const over = (labels.length ? labels[labels.length - 1].ly : 0) - (ch - 10);
        if (over > 0) labels.forEach(l => { l.ly -= over; });
        labels.forEach(l => { ctx.fillStyle = l.col; ctx.textAlign = 'left'; ctx.fillText(l.t1, Lm + W + 4, l.ly - 5); ctx.fillText(l.t2, Lm + W + 4, l.ly + 6); });
        labels.length = 0;
    };
    const vline = (i, col, label, align) => {
        const x = X(i); ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x, Tm); ctx.lineTo(x, Tm + H); ctx.stroke(); ctx.setLineDash([]);
        if (label) { ctx.fillStyle = col; ctx.textAlign = align || 'center'; ctx.fillText(label, align === 'right' ? x - 3 : align === 'left' ? x + 3 : Math.min(Lm + W - 14, Math.max(Lm + 14, x)), Tm - 5); }
    };
    const dot = (i, col, rad, ring) => { const x = X(i), y = Y(T[i].p); ctx.beginPath(); ctx.arc(x, y, rad, 0, 7); if (ring) { ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke(); } else { ctx.fillStyle = col; ctx.fill(); } };
    const path = (from, to, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w || 1.6; ctx.beginPath(); for (let i = from; i <= to; i++) { const x = X(i), y = Y(T[i].p); i === from ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); };

    // ---- strategy backdrop and levels ----
    if (key === 'touch') {
        zone(lv.hi, hi, C.green, 0.10); zone(lo, lv.lo, C.red, 0.10);
        hline(lv.hi, C.green, 'TOUCH UP', true); hline(lv.lo, C.red, 'TOUCH DOWN', true);
    } else if (key === 'notouch') {
        zone(lv.lo, lv.hi, C.green, 0.07); zone(lv.hi, hi, C.red, 0.10); zone(lo, lv.lo, C.red, 0.10);
        hline(lv.hi, C.green, 'NO TOUCH UP', false); hline(lv.lo, C.red, 'NO TOUCH DN', false);
    } else if (key === 'endsbetween') {
        zone(lv.loI, lv.hiI, C.green, 0.10); zone(lv.hiI, lv.hiO, C.amber, 0.10); zone(lv.loO, lv.loI, C.amber, 0.10);
        zone(lv.hiO, hi, C.red, 0.10); zone(lo, lv.loO, C.red, 0.10);
        hline(lv.hiO, C.red, 'OUTER HI', false); hline(lv.hiI, C.green, 'INNER HI', false); hline(lv.loI, C.green, 'INNER LO', false); hline(lv.loO, C.red, 'OUTER LO', false);
    } else if (key === 'reset' && run) {
        hline(r.B0, C.blue, 'ENTRY', true, X(e), Lm + W);
        if (r.rp != null) { hline(r.callBar, C.green, 'CALL BAR', false, X(r.ri), Lm + W); hline(r.putBar, C.red, 'PUT BAR', false, X(r.ri), Lm + W); }
        vline(r.ri, C.amber, 'RESET');
    } else if (key === 'asian' && run && r.avgs) {
        for (let k = 0; k < r.avgs.length - 1; k++) {
            const i = e + k, y1 = Y(T[i].p), y2 = Y(T[i + 1].p), a1 = Y(r.avgs[k]), a2 = Y(r.avgs[k + 1]);
            ctx.globalAlpha = 0.22; ctx.fillStyle = T[i].p >= r.avgs[k] ? C.green : C.red;
            ctx.beginPath(); ctx.moveTo(X(i), y1); ctx.lineTo(X(i + 1), y2); ctx.lineTo(X(i + 1), a2); ctx.lineTo(X(i), a1); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
        }
        ctx.strokeStyle = C.amber; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.beginPath();
        r.avgs.forEach((v, k) => { const x = X(e + k), y = Y(v); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); ctx.setLineDash([]);
        labels.push({ y: Y(r.avg), col: C.amber, t1: 'AVERAGE', t2: hvFmt(r.avg) });
    } else if (key === 'hilotick' && run) {
        const s = r.s;
        if (r.hiIdx >= 0) hline(T[r.hiIdx].p, C.green, 'HIGH', true, X(s), Lm + W);
        if (r.loIdx >= 0) hline(T[r.loIdx].p, C.red, 'LOW', true, X(s), Lm + W);
    }
    if (run && (key === 'touch' || key === 'notouch' || key === 'endsbetween' || key === 'updown' || key === 'asian' || key === 'hilotick' || key === 'reset')) {
        vline(e, C.dim, 'ENTRY', 'right');
        if (hv.dur && hv.dur.u === 't' && r.last != null) vline(r.last, C.dim, 'EXIT', 'left');
    }

    flushLabels();

    // ---- price path ----
    if (key === 'updown' && run) {
        path(i0, Math.min(e, n1), C.dim, 1.4);
        for (let i = e + 1; i <= Math.min(nEnd, r.last != null ? r.last : nEnd); i++) {
            const up = T[i].p > T[i - 1].p, dn = T[i].p < T[i - 1].p;
            ctx.strokeStyle = up ? C.green : dn ? C.red : C.amber; ctx.lineWidth = 2.4;
            ctx.beginPath(); ctx.moveTo(X(i - 1), Y(T[i - 1].p)); ctx.lineTo(X(i), Y(T[i].p)); ctx.stroke();
        }
        if (nEnd > r.end) path(r.end, nEnd, C.dim, 1.2);
    } else if (cd) { if (run) path(Math.max(i0, e), nEnd, C.txt, 1.4); }
    else path(i0, nEnd, C.txt, 1.6);

    // ---- markers ----
    if (key === 'touch' || key === 'notouch') {
        if (run && r.tA >= 0) { dot(r.tA, C.green, 5, true); ctx.fillStyle = C.green; ctx.textAlign = 'center'; ctx.fillText('touch', X(r.tA), Y(T[r.tA].p) - 11); }
        if (run && r.tB >= 0) { dot(r.tB, C.red, 5, true); ctx.fillStyle = C.red; ctx.textAlign = 'center'; ctx.fillText('touch', X(r.tB), Y(T[r.tB].p) + 13); }
    } else if (key === 'endsbetween') {
        if (run && r.complete) { const x = r.exit; dot(r.end, r.inside ? C.green : r.outside ? C.red : C.amber, 6, false); }
        ctx.fillStyle = C.dim; ctx.textAlign = 'left'; ctx.fillText('only the final tick counts', Lm + 6, Tm + H - 8);
    } else if (key === 'updown' && run) {
        for (let i = e; i <= Math.min(nEnd, r.last != null ? r.last : nEnd); i++) { dot(i, C.txt, 2.4); ctx.fillStyle = C.dim; ctx.textAlign = 'center'; ctx.fillText(String(i - e + 1), X(i), Tm + H + 11); }
        if (r.bu >= 0) { dot(r.bu, C.green, 7, true); ctx.fillStyle = C.green; ctx.textAlign = 'center'; ctx.fillText('Ups \u2717', X(r.bu), Y(T[r.bu].p) - 12); }
        if (r.bd >= 0) { dot(r.bd, C.red, 5, true); ctx.fillStyle = C.red; ctx.textAlign = 'center'; ctx.fillText('Downs \u2717', X(r.bd), Y(T[r.bd].p) + 14); }
    } else if (key === 'hilotick' && run) {
        for (let i = r.s; i <= Math.min(nEnd, r.s + 4); i++) { dot(i, C.txt, 3); ctx.fillStyle = C.dim; ctx.textAlign = 'center'; ctx.fillText(String(i - r.s + 1), X(i), Tm + H + 11); }
        const sa = r.s + hv.sel.a - 1, sb2 = r.s + hv.sel.b - 1;
        if (sa <= nEnd) { dot(sa, C.green, 10, true); ctx.fillStyle = C.green; ctx.textAlign = 'center'; ctx.fillText('H pick', X(sa), Y(T[sa].p) - 15); }
        if (sb2 <= nEnd) { dot(sb2, C.red, 6, true); ctx.fillStyle = C.red; ctx.textAlign = 'center'; ctx.fillText('L pick', X(sb2), Y(T[sb2].p) + 17); }
        if (r.complete && r.hiIdx >= 0) { dot(r.hiIdx, C.green, 4); dot(r.loIdx, C.red, 4); }
    } else if ((key === 'asian' || key === 'reset') && run) {
        if (r.complete) dot(r.end, C.amber, 6, false);
        if (key === 'reset' && r.rp != null) dot(r.ri, C.amber, 5, true);
    }
    if (!run) { ctx.fillStyle = C.dim; ctx.textAlign = 'left'; ctx.fillText('Preview: levels move with price until you execute', Lm + 6, Tm + 8); }
    // current tick marker
    dot(nEnd, C.txt, 3.2);
    ctx.fillStyle = C.txt; ctx.textAlign = 'right'; ctx.fillText(hvFmt(T[nEnd].p), X(nEnd) - 8, Math.min(Tm + H - 6, Math.max(Tm + 8, Y(T[nEnd].p) - 10)));
}

function hvDrawVanilla(ctx, cw, ch, C) {
    const v = hvVanilla(), T = hv.ticks, now = T.length ? T[T.length - 1].p : null;
    ctx.font = '10px monospace'; ctx.textBaseline = 'middle';
    if (v.K == null || !v.pl) { ctx.fillStyle = C.dim; ctx.textAlign = 'center'; ctx.fillText('Refresh quotes to see the payoff curve', cw / 2, ch / 2); return; }
    const exitP = hv.mode === 'done' && hv.exitSpot != null ? hv.exitSpot : now;
    const reach = Math.max(v.prem / v.nA, v.prem / v.nB) * 1.9;
    let xLo = v.K - reach, xHi = v.K + reach;
    [now, exitP].forEach(p => { if (p != null) { xLo = Math.min(xLo, p - reach * 0.15); xHi = Math.max(xHi, p + reach * 0.15); } });
    const yMin = -v.prem * 1.25, yMax = Math.max(v.pl(xLo), v.pl(xHi), v.prem * 0.8) * 1.12;
    const Lm = 8, Rm = 12, Tm = 14, Bm = 22, W = cw - Lm - Rm, H = ch - Tm - Bm;
    const X = x => Lm + (x - xLo) / (xHi - xLo) * W, Y = y => Tm + (yMax - y) / (yMax - yMin) * H;
    const y0 = Y(0);
    ctx.strokeStyle = 'rgba(128,128,128,0.14)'; ctx.lineWidth = 1;
    for (let g = 0; g <= 4; g++) { const y = Tm + H * g / 4; ctx.beginPath(); ctx.moveTo(Lm, y); ctx.lineTo(Lm + W, y); ctx.stroke(); }
    // filled payoff areas
    const steps = 120;
    for (let s = 0; s < steps; s++) {
        const xa = xLo + (xHi - xLo) * s / steps, xb = xLo + (xHi - xLo) * (s + 1) / steps, pa = v.pl(xa), pb = v.pl(xb), pm = (pa + pb) / 2;
        ctx.globalAlpha = 0.25; ctx.fillStyle = pm >= 0 ? C.green : C.red;
        ctx.beginPath(); ctx.moveTo(X(xa), y0); ctx.lineTo(X(xa), Y(pa)); ctx.lineTo(X(xb), Y(pb)); ctx.lineTo(X(xb), y0); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
    }
    // zero line and payoff curve
    ctx.strokeStyle = C.dim; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(Lm, y0); ctx.lineTo(Lm + W, y0); ctx.stroke();
    ctx.strokeStyle = C.txt; ctx.lineWidth = 2; ctx.beginPath();
    [xLo, v.K, xHi].forEach((x, k) => { k ? ctx.lineTo(X(x), Y(v.pl(x))) : ctx.moveTo(X(x), Y(v.pl(x))); }); ctx.stroke();
    // strike and break-evens
    const vl = (x, col, label, y) => { ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(X(x), Tm); ctx.lineTo(X(x), Tm + H); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.fillText(label, Math.min(Lm + W - 22, Math.max(Lm + 22, X(x))), y); };
    vl(v.K, C.amber, `strike ${hvFmt(v.K)}`, Tm + H + 11);
    vl(v.beUp, C.green, `BE ${hvFmt(v.beUp)}`, Tm + 6); vl(v.beDn, C.green, `BE ${hvFmt(v.beDn)}`, Tm + 6);
    ctx.fillStyle = C.red; ctx.textAlign = 'center'; ctx.fillText(`max loss -${v.prem.toFixed(2)}`, X(v.K), Y(-v.prem) + 10);
    // where price is now / where it ended
    if (exitP != null) {
        const px = X(exitP), py = Y(v.pl(exitP));
        ctx.strokeStyle = C.blue; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(px, Tm); ctx.lineTo(px, Tm + H); ctx.stroke();
        ctx.beginPath(); ctx.arc(px, py, 5, 0, 7); ctx.fillStyle = C.blue; ctx.fill();
        ctx.fillStyle = C.blue; ctx.textAlign = px > cw / 2 ? 'right' : 'left';
        ctx.fillText(`${hv.mode === 'done' ? 'exit' : 'now'} ${hvFmt(exitP)}  ${hvMoney(v.pl(exitP))}`, px + (px > cw / 2 ? -8 : 8), Math.max(Tm + 22, py - 10));
    }
}

window.addEventListener('resize', hvSchedule);


hgStrategySelect.addEventListener('change', applyHedgeStrategyUI);
btnHgRefresh.addEventListener('click', hgRefreshQuotes);
btnHgExecute.addEventListener('click', hgExecuteBarrierHedge);
applyHedgeStrategyUI();


// --- Hedge countdown: ticks remaining (tick durations) or mm:ss (minute durations) ---
let hgCd = null, hgCdTimer = null;
const hgCdBox = document.getElementById('hg-countdown');
const hgCdLabel = document.getElementById('hg-cd-label');
const hgCdValue = document.getElementById('hg-cd-value');
const hgCdBar = document.getElementById('hg-cd-bar');

function hgFmtClock(ms) {
    const s = Math.ceil(ms / 1000), hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
    const p = n => String(n).padStart(2, '0');
    return hh ? `${hh}:${p(mm)}:${p(ss)}` : `${p(mm)}:${p(ss)}`;
}
function hgRenderCountdown() {
    if (!hgCd || !hgCdBox) return;
    hgCdBox.style.display = 'block';
    let label, value, pct;
    if (hgCd.settled) { label = 'Hedge finished'; value = 'Settled'; pct = 100; }
    else if (hgCd.u === 't') {
        const done = Math.max(0, hgCd.ticksSeen - 1), rem = Math.max(0, hgCd.v - done);
        label = 'Ticks remaining'; value = rem ? `${rem} / ${hgCd.v}` : 'settling...'; pct = done / hgCd.v * 100;
    } else {
        const ms = Math.max(0, hgCd.endMs - Date.now());
        label = 'Time remaining'; value = ms ? hgFmtClock(ms) : 'settling...'; pct = (1 - ms / hgCd.totalMs) * 100;
    }
    hgCdLabel.textContent = label;
    hgCdValue.textContent = value;
    hgCdBar.style.width = Math.min(100, Math.max(0, pct)) + '%';
}
function hgStartCountdown(runId, dur) {
    if (hgCdTimer) clearInterval(hgCdTimer);
    hgCd = { runId, u: dur.u, v: dur.v, ticksSeen: 0, settled: false,
             totalMs: hgDurSecs(dur) * 1000,
             endMs: dur.u === 't' ? 0 : Date.now() + hgDurSecs(dur) * 1000 + 2000 };
    hgRenderCountdown();
    if (dur.u !== 't') hgCdTimer = setInterval(hgRenderCountdown, 500);
}
function hgTickCountdown() {
    if (hgCd && hgCd.u === 't' && !hgCd.settled) { hgCd.ticksSeen++; hgRenderCountdown(); }
}
function hgSyncCountdown(contract) {
    if (!hgCd || hgCd.u === 't' || hgContractToRun[contract.contract_id] !== hgCd.runId || !contract.date_expiry) return;
    hgCd.endMs = contract.date_expiry * 1000;
    if (contract.date_start) hgCd.totalMs = Math.max(1000, hgCd.endMs - contract.date_start * 1000);
}
function hgFinishCountdown(runId) {
    if (!hgCd || hgCd.runId !== runId) return;
    hgCd.settled = true;
    if (hgCdTimer) { clearInterval(hgCdTimer); hgCdTimer = null; }
    hgRenderCountdown();
}


// --- Fire an action on the next incoming tick (keeps paired legs on the same entry spot) ---
let hgTickQueue = null, hgTickQueueTimer = null;
function hgFireOnNextTick(fn) {
    if (hgTickQueueTimer) clearTimeout(hgTickQueueTimer);
    hgTickQueue = fn;
    hgTickQueueTimer = setTimeout(() => { if (hgTickQueue) { const f = hgTickQueue; hgTickQueue = null; f(); } }, 4000); // fallback
}

// ---------------------------------------------------------------------
// AUTO CASH OUT (early sell) - Rise/Fall minute trades + timed hedge legs.
// Tick-based contracts cannot be sold early, so they are skipped.
// ---------------------------------------------------------------------
const acoEl = id => document.getElementById(id);
const acoSent = new Set();
const acoRunLegs = {};   // hedge run id -> { contract_id: {id, bid, buy} }

function acoSell(cid, why) {
    if (acoSent.has(cid)) return;
    acoSent.add(cid);
    hgProposal({ sell: cid, price: 0 }).then(r => {
        if (r.error) logToConsole(`[Cash Out] Could not sell #${cid}: ${r.error.message}`, "error-msg");
        else logToConsole(`[Cash Out] ${why} - sold #${cid}${r.sell && r.sell.sold_for != null ? ` for ${r.sell.sold_for}` : ''}.`, "success-msg");
    });
}

function autoCashOutCheck(c) {
    if (!c || !c.contract_id || c.is_sold || (c.status && c.status !== 'open')) return;
    if (c.tick_count != null || !c.date_expiry || !c.is_valid_to_sell) return;   // time-based, sellable only
    const bid = parseFloat(c.bid_price), buy = parseFloat(c.buy_price);
    if (isNaN(bid) || isNaN(buy) || buy <= 0) return;

    if (rfActiveContractIds.has(c.contract_id) && acoEl('rf-cashout') && acoEl('rf-cashout').checked) {
        const tp = parseFloat(acoEl('rf-cashout-tp').value) || 0, sl = parseFloat(acoEl('rf-cashout-sl').value) || 0;
        const pct = (bid - buy) / buy * 100;
        if (tp > 0 && pct >= tp) acoSell(c.contract_id, `Rise/Fall hit +${pct.toFixed(1)}%`);
        else if (sl > 0 && pct <= -sl) acoSell(c.contract_id, `Rise/Fall hit ${pct.toFixed(1)}%`);
        return;
    }

    const runId = hgContractToRun[c.contract_id];
    if (runId && acoEl('hg-cashout') && acoEl('hg-cashout').checked) {
        const legs = acoRunLegs[runId] || (acoRunLegs[runId] = {});
        legs[c.contract_id] = { id: c.contract_id, bid, buy };
        const list = Object.values(legs);
        const expected = hgRunState[runId] ? hgRunState[runId].legs : 2;
        if (list.length < expected) return;   // wait until every leg has reported a value
        const totalBuy = list.reduce((s, l) => s + l.buy, 0), totalBid = list.reduce((s, l) => s + l.bid, 0);
        const pct = (totalBid - totalBuy) / totalBuy * 100;
        const tp = parseFloat(acoEl('hg-cashout-tp').value) || 0, sl = parseFloat(acoEl('hg-cashout-sl').value) || 0;
        if (tp > 0 && pct >= tp) list.forEach(l => acoSell(l.id, `Hedge combined +${pct.toFixed(1)}%`));
        else if (sl > 0 && pct <= -sl) list.forEach(l => acoSell(l.id, `Hedge combined ${pct.toFixed(1)}%`));
    }
}


// --- Rise/Fall countdown: ticks remaining (tick trades) or mm:ss (minute trades) ---
let rfCd = null, rfCdTimer = null;
function rfRenderCountdown() {
    const box = document.getElementById('rf-countdown');
    if (!rfCd || !box) return;
    box.style.display = 'block';
    let label, value, pct;
    if (rfCd.settled) { label = 'Trade finished'; value = 'Settled'; pct = 100; }
    else if (rfCd.ticks != null) {
        const rem = Math.max(0, rfCd.ticks - rfCd.seen);
        label = 'Ticks remaining'; value = rem ? `${rem} / ${rfCd.ticks}` : 'settling...'; pct = rfCd.seen / rfCd.ticks * 100;
    } else {
        const ms = Math.max(0, rfCd.endMs - Date.now());
        label = 'Time remaining'; value = ms ? hgFmtClock(ms) : 'settling...'; pct = (1 - ms / rfCd.totalMs) * 100;
    }
    document.getElementById('rf-cd-label').textContent = label;
    document.getElementById('rf-cd-value').textContent = value;
    document.getElementById('rf-cd-bar').style.width = Math.min(100, Math.max(0, pct)) + '%';
}
function rfCountdownUpdate(c) {
    if (!c || !c.contract_id || !rfActiveContractIds.has(c.contract_id) && !(rfCd && rfCd.id === c.contract_id)) return;
    const finished = c.is_sold || (c.status && c.status !== 'open');
    if (finished) {
        if (rfCd && rfCd.id === c.contract_id) {
            rfCd.settled = true;
            if (rfCdTimer) { clearInterval(rfCdTimer); rfCdTimer = null; }
            rfRenderCountdown();
        }
        return;
    }
    if (!rfCd || rfCd.settled) {   // a new trade: start tracking it
        if (rfCdTimer) clearInterval(rfCdTimer);
        rfCd = { id: c.contract_id, settled: false, seen: 0, ticks: null, endMs: 0, totalMs: 1000 };
        if (c.tick_count != null) rfCd.ticks = parseInt(c.tick_count, 10);
        else rfCdTimer = setInterval(rfRenderCountdown, 500);
    }
    if (rfCd.id !== c.contract_id) return;
    if (rfCd.ticks != null && Array.isArray(c.tick_stream)) rfCd.seen = c.tick_stream.length;
    if (rfCd.ticks == null && c.date_expiry) {
        rfCd.endMs = c.date_expiry * 1000;
        if (c.date_start) rfCd.totalMs = Math.max(1000, rfCd.endMs - c.date_start * 1000);
    }
    rfRenderCountdown();
}
function rfTickCountdown() {
    if (rfCd && rfCd.ticks != null && !rfCd.settled) { rfCd.seen = Math.min(rfCd.ticks, rfCd.seen + 1); rfRenderCountdown(); }
}


// =====================================================================
// ENTRY ADVISOR - back-tests the exact hedge on recent ticks against the quoted
// payouts, warns when the setup has no edge, and scans other markets.
// NOTE: synthetic-index ticks are random. This measures recent conditions and
// how fairly the payouts are priced; it cannot predict the next tick.
// =====================================================================
const hgVerdictEl = document.getElementById('hg-verdict');
const hgAdviceEl = document.getElementById('hg-advice');
const hgSuggestEl = document.getElementById('hg-suggest');
const hgGuardEl = document.getElementById('hg-guard');
const hgHistCache = {};
let hgLastAnalysis = null;

async function hgGetHistory(symbol, count) {
    const c = hgHistCache[symbol];
    if (c && c.count >= count && Date.now() - c.t < 45000) return c.data;
    const r = await hgProposal({ ticks_history: symbol, count, end: 'latest', style: 'ticks' });
    if (!r.history || !r.history.prices || r.history.prices.length < 100) return null;
    const data = { prices: r.history.prices.map(Number), times: (r.history.times || []).map(Number) };
    hgHistCache[symbol] = { t: Date.now(), count, data };
    return data;
}
const hgStd = a => { if (a.length < 2) return 0; const m = a.reduce((s, x) => s + x, 0) / a.length; return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / a.length); };
const hgDiffs = p => p.slice(1).map((x, i) => x - p[i]);
function hgTickSecs(times) {
    const d = hgDiffs(times).sort((a, b) => a - b);
    return d.length ? (d[Math.floor(d.length / 2)] || 2) : 2;
}
const hgDurTicks = (dur, interval) => dur.u === 't' ? dur.v : Math.max(1, Math.round(hgDurSecs(dur) / interval));
function hgDigitsOf(prices) {
    const dec = Math.max(...prices.slice(-200).map(p => (String(p).split('.')[1] || '').length));
    return prices.map(p => parseInt(p.toFixed(dec).slice(-1), 10));
}

function hgLegWins(leg, off, w) {
    const hi = w.mx - w.p0, lo = w.p0 - w.mn, dev = Math.max(hi, lo), end = Math.abs(w.exit - w.p0);
    switch (leg.type) {
        case 'ONETOUCH': return (leg.sign === '+' ? hi : lo) >= off;
        case 'NOTOUCH': return (leg.sign === '+' ? hi : lo) < off;
        case 'EXPIRYRANGE': return end < off;
        case 'EXPIRYMISS': return end >= off;
        case 'RANGE': return dev < off;
        case 'UPORDOWN': return dev >= off;
        case 'TICKHIGH': { const k = hgSelTick(leg) - 1; return !!w.ticks && w.ticks.every((p, x) => x === k || p < w.ticks[k]); }
        case 'TICKLOW': { const k = hgSelTick(leg) - 1; return !!w.ticks && w.ticks.every((p, x) => x === k || p > w.ticks[k]); }
        case 'ASIANU': return w.exit > w.avg;
        case 'ASIAND': return w.exit < w.avg;
        case 'RESETCALL': return w.exit > (w.mid < w.p0 ? w.mid : w.p0);
        case 'RESETPUT': return w.exit < (w.mid > w.p0 ? w.mid : w.p0);
        case 'RUNHIGH': return w.up;
        case 'RUNLOW': return w.dn;
    }
    return false;
}
function hgBarrierEV(prices, n, o) {
    let N = 0, a = 0, b = 0, none = 0;
    const needTicks = /^TICK/.test(o.legA.type) || /^TICK/.test(o.legB.type);
    for (let i = 0; i + n < prices.length; i++) {
        let mx = -Infinity, mn = Infinity, up = true, dn = true, prev = prices[i], sum = 0;
        for (let k = 1; k <= n; k++) {
            const p = prices[i + k];
            if (p > mx) mx = p; if (p < mn) mn = p;
            if (!(p > prev)) up = false; if (!(p < prev)) dn = false;
            prev = p; sum += p;
        }
        const w = { p0: prices[i], mx, mn, exit: prices[i + n], up, dn, avg: sum / n, mid: prices[i + Math.floor(n / 2)], ticks: needTicks ? prices.slice(i, i + 5) : null };
        const wa = hgLegWins(o.legA, o.offA, w), wb = hgLegWins(o.legB, o.offB, w);
        N++; if (wa) a++; if (wb) b++; if (!wa && !wb) none++;
    }
    const pA = a / N, pB = b / N, stake = o.askA + o.askB;
    const ev = pA * o.payA + pB * o.payB - stake;
    const varr = o.payA * o.payA * pA * (1 - pA) + o.payB * o.payB * pB * (1 - pB);
    return { N, ev, stake, evPct: ev / stake * 100, z: ev / (Math.sqrt(varr / Math.max(1, N / n)) || 1), pA, pB, bothLose: none / N };
}
function hgDigitEV(digs, o) {
    let N = 0, pO = 0, pU = 0, gap = 0; const pm = {};
    for (let i = o.n; i < digs.length; i++) {
        const d = digs[i]; N++;
        if (d > o.over) pO++; if (d < o.under) pU++;
        if (!(d > o.over) && !(d < o.under)) gap++;
        pm[d] = (pm[d] || 0) + 1;
    }
    pO /= N; pU /= N;
    let ev = pO * o.payO + pU * o.payU - o.askO - o.askU, stake = o.askO + o.askU;
    let varr = o.payO * o.payO * pO * (1 - pO) + o.payU * o.payU * pU * (1 - pU);
    (o.cover || []).forEach(c => { const p = (pm[c.d] || 0) / N; ev += p * c.pay - c.ask; stake += c.ask; varr += c.pay * c.pay * p * (1 - p); });
    return { N, ev, stake, evPct: ev / stake * 100, z: ev / (Math.sqrt(varr / Math.max(1, N / o.n)) || 1), pA: pO, pB: pU, bothLose: gap / N };
}

async function hgQuoteDigit(type, digit, ticks, stake) {
    const symKey = hgProposalStyle === 0 ? 'underlying_symbol' : 'symbol';
    const r = await hgProposal({ proposal: 1, amount: stake, basis: 'stake', contract_type: type, currency: currencyText.textContent || 'USD',
        duration: ticks, duration_unit: 't', barrier: String(digit), [symKey]: marketDropdown.value });
    return r.proposal || { error: r.error };
}

const hgPct = x => (x * 100).toFixed(1) + '%';
function hgVerdictOf(res, calmPref, volRatio) {
    let v = res.z >= 1 ? 'ENTER' : res.z > -1 ? 'MARGINAL' : 'AVOID';
    if (v === 'ENTER' && calmPref && volRatio > 1.5) v = 'MARGINAL';
    return v;
}
function hgShowVerdict(v) {
    hgVerdictEl.textContent = v === 'ENTER' ? 'ENTER' : v === 'MARGINAL' ? 'MARGINAL - NO CLEAR EDGE' : v === 'AVOID' ? 'AVOID' : v;
    hgVerdictEl.className = v === 'ENTER' ? 'success-msg' : v === 'AVOID' ? 'error-msg' : 'system-msg';
}

async function hgAnalyze(silent) {
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) { logToConsole("Error: connect the stream first.", "error-msg"); return null; }
    const sym = marketDropdown.value, key = hgStrategySelect.value;
    hgAdviceEl.textContent = 'Analyzing recent ticks...';
    hgSuggestEl.innerHTML = '';
    const hist = await hgGetHistory(sym, 1500);
    if (!hist) { hgAdviceEl.textContent = "Couldn't load tick history for this market, so no analysis is available."; hgShowVerdict('UNKNOWN'); return null; }
    const interval = hgTickSecs(hist.times);
    const diffs = hgDiffs(hist.prices);
    const volRatio = (hgStd(diffs.slice(-60)) / (hgStd(diffs) || 1)) || 1;
    const lines = [];
    if (key === 'vanilla') return hgAnalyzeVanilla(sym, hist, interval, volRatio);
    let res, info, calmPref = false;

    if (key === 'digits') {
        const d = getHedgeDigits();
        if (d.error) { hgAdviceEl.textContent = d.error; return null; }
        const n = Math.max(1, parseInt(hgDurationInput.value, 10) || 1), stake = parseFloat(hgStakeInput.value);
        const mStake = parseFloat(document.getElementById('hg-matches-stake').value);
        const [qo, qu] = await Promise.all([hgQuoteDigit('DIGITOVER', d.over, n, stake), hgQuoteDigit('DIGITUNDER', d.under, n, stake)]);
        if (qo.error || qu.error) { hgAdviceEl.textContent = `Quote failed: ${(qo.error || qu.error).message}`; return null; }
        const cover = [];
        if (document.getElementById('hg-matches-cover').checked && mStake > 0) {
            for (const g of hedgeGapDigits(d.over, d.under)) {
                const qm = await hgQuoteDigit('DIGITMATCH', g, n, mStake);
                if (!qm.error) cover.push({ d: g, pay: qm.payout, ask: qm.ask_price });
            }
        }
        info = { n, over: d.over, under: d.under, payO: qo.payout, askO: qo.ask_price, payU: qu.payout, askU: qu.ask_price, cover };
        const digs = hgDigitsOf(hist.prices);
        res = hgDigitEV(digs, info);
        const gapSet = hedgeGapDigits(d.over, d.under), last100 = digs.slice(-100);
        const gapNow = last100.filter(x => gapSet.includes(x)).length / last100.length;
        lines.push(`Over ${d.over} hit ${hgPct(res.pA)}, Under ${d.under} hit ${hgPct(res.pB)}; both lose ${hgPct(res.bothLose)} (last 100 ticks: gap digits ${hgPct(gapNow)}, expected ${hgPct(gapSet.length / 10)}).`);
        if (cover.length) lines.push(`Matches cover on ${cover.map(c => c.d).join(' & ')} included in the result.`);
        lines.push('Last digits are random, so a run of gap digits does not make the next digit more likely.');
    } else {
        if (!hgQuotes || hgQuotes.strat !== key || Date.now() - hgQuotes.time > 20000) { hgAdviceEl.textContent = 'Fetching quotes...'; if (!(await hgRefreshQuotes())) { hgAdviceEl.textContent = 'Could not get quotes, so no analysis is available.'; return null; } }
        const st = HG_STRATS[key], q = hgQuotes, n = hgDurTicks(q.dur, interval);
        info = { n, legA: st.a, legB: st.b, offA: q.a.off, offB: q.b.off, payA: q.a.q.payout, askA: q.a.q.ask_price, payB: q.b.q.payout, askB: q.b.q.ask_price, sigma: hgStd(diffs), dur: q.dur };
        res = hgBarrierEV(hist.prices, n, info);
        calmPref = ['RANGE', 'EXPIRYRANGE', 'NOTOUCH'].includes(st.a.type);
        lines.push(`${st.a.label} hit ${hgPct(res.pA)}, ${st.b.label} hit ${hgPct(res.pB)}; both lose ${hgPct(res.bothLose)}.`);
        if (/^RESET/.test(st.a.type)) lines.push('Note: Reset contracts use an approximate model in the back-test.');
        lines.push(`Trade length ~${n} ticks (${interval.toFixed(1)}s per tick).`);
    }
    lines.push(`Back-test: ${res.N} recent windows. Expected result per run: ${res.ev >= 0 ? '+' : ''}${res.ev.toFixed(2)} on ${res.stake.toFixed(2)} staked (${res.evPct.toFixed(1)}%, confidence z=${res.z.toFixed(1)}).`);
    lines.push(`Recent volatility is ${volRatio.toFixed(2)}x the longer-run level${volRatio > 1.5 ? ' (elevated)' : volRatio < 0.7 ? ' (calm)' : ' (normal)'}${calmPref && volRatio > 1.5 ? ', which works against a "stays inside" leg' : ''}.`);
    if (res.N < 300) lines.push('Warning: small sample, treat this loosely.');
    const verdict = hgVerdictOf(res, calmPref, volRatio);
    lines.push(verdict === 'ENTER' ? 'Result: the recent data supports this setup, but that can change quickly.'
        : verdict === 'AVOID' ? 'Result: on recent data this setup loses money on average. Skip it, change the setup, or try another market.'
        : 'Result: no statistically clear edge either way. Entering is a coin flip against the payout margin.');
    hgShowVerdict(verdict);
    hgAdviceEl.innerHTML = lines.map(l => `<div style="margin-bottom:3px;">${l}</div>`).join('');
    hgLastAnalysis = { key, sym, info, res, interval, verdict };
    return hgLastAnalysis;
}

async function hgScanMarkets() {
    if (hgStrategySelect.value === 'vanilla') { hgSuggestEl.textContent = 'Market scanning is not available for Vanilla straddles.'; return; }
    if (!hgLastAnalysis || hgLastAnalysis.sym !== marketDropdown.value || hgLastAnalysis.key !== hgStrategySelect.value) {
        if (!(await hgAnalyze(true))) return;
    }
    const base = hgLastAnalysis, info = base.info, key = base.key;
    const opts = [...marketDropdown.options].filter(o => o.value && o.value !== base.sym);
    const vols = opts.filter(o => /volatility/i.test(o.text));
    const list = (vols.length ? vols : opts).slice(0, 12);
    const found = [];
    for (let i = 0; i < list.length; i++) {
        hgSuggestEl.innerHTML = `<div style="font-size:0.8rem;color:var(--text-secondary);">Scanning markets ${i + 1}/${list.length}...</div>`;
        const o = list[i];
        const hist = await hgGetHistory(o.value, 800);
        if (!hist) continue;
        let r;
        if (key === 'digits') r = hgDigitEV(hgDigitsOf(hist.prices), info);
        else {
            const itv = hgTickSecs(hist.times), n = hgDurTicks(info.dur, itv), sig = hgStd(hgDiffs(hist.prices));
            const k = { a: info.offA / (info.sigma * Math.sqrt(info.n) || 1), b: info.offB / (info.sigma * Math.sqrt(info.n) || 1) };
            r = hgBarrierEV(hist.prices, n, { ...info, offA: k.a * sig * Math.sqrt(n), offB: k.b * sig * Math.sqrt(n) });
        }
        found.push({ sym: o.value, name: o.text, r });
    }
    found.sort((a, b) => b.r.z - a.r.z);
    const better = found.filter(f => f.r.z > base.res.z).slice(0, 3);
    hgSuggestEl.innerHTML = '';
    const head = document.createElement('div');
    head.style.cssText = 'font-size:0.8rem;margin-bottom:4px;';
    head.textContent = better.length ? `Markets that back-test better than ${marketDropdown.selectedOptions[0].text} right now:` : 'No scanned market looks better than the current one right now.';
    hgSuggestEl.appendChild(head);
    better.forEach(f => {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:0.8rem;padding:4px 0;';
        const t = document.createElement('span');
        t.textContent = `${f.name}: ${f.r.evPct >= 0 ? '+' : ''}${f.r.evPct.toFixed(1)}% per run, both lose ${hgPct(f.r.bothLose)}`;
        const b = document.createElement('button');
        b.className = 'btn-secondary'; b.style.padding = '2px 10px'; b.textContent = 'Switch';
        b.addEventListener('click', () => {
            marketDropdown.value = f.sym;
            marketDropdown.dispatchEvent(new Event('change'));
            hgQuotes = null; hgLastAnalysis = null; hgSuggestEl.innerHTML = '';
            hgAdviceEl.textContent = `Switched to ${f.name}. Press Refresh quotes, then Analyze entry to confirm with real payouts.`;
            hgShowVerdict('Not analyzed');
            logToConsole(`[Hedge] Switched market to ${f.name}.`);
        });
        row.appendChild(t); row.appendChild(b); hgSuggestEl.appendChild(row);
    });
    const note = document.createElement('div');
    note.style.cssText = 'font-size:0.72rem;color:var(--text-secondary);';
    note.textContent = 'Estimate: assumes the same payouts as the current market (true for constant-volatility indices). Always confirm with fresh quotes after switching.';
    hgSuggestEl.appendChild(note);
}

// Gate used before real orders: runs the advisor and asks for confirmation unless it says ENTER.
async function hgGate() {
    if (window.hxBypassGate) return true;
    if (!hgGuardEl || !hgGuardEl.checked) return true;
    const adv = await hgAnalyze(true);
    if (!adv) return confirm('The advisor could not analyze this setup. Execute anyway?');
    if (adv.verdict === 'ENTER') return true;
    return confirm(`Entry Advisor: ${adv.verdict}\nExpected result per run: ${adv.res.evPct.toFixed(1)}% (z=${adv.res.z.toFixed(1)}).\n\nExecute anyway?`);
}

document.getElementById('btn-hg-analyze').addEventListener('click', () => hgAnalyze(false));
document.getElementById('btn-hg-scan').addEventListener('click', hgScanMarkets);
hgStrategySelect.addEventListener('change', () => { hgLastAnalysis = null; hgShowVerdict('Not analyzed'); hgAdviceEl.textContent = ''; hgSuggestEl.innerHTML = ''; });


// Which tick (1-5) each High Tick / Low Tick leg is betting on
const hgSelTick = leg => Math.min(5, Math.max(1, parseInt(document.getElementById(leg.type === 'TICKHIGH' ? 'hg-high-tick' : 'hg-low-tick').value, 10) || 1));


// =====================================================================
// VANILLA STRADDLE - long call + long put at the same strike and expiry.
// Premium is the most you can lose; payout = payout-per-point x distance past the strike.
// =====================================================================
const hgVanillaStrike = () => (document.getElementById('hg-vanilla-strike').value || '+0.00');
const hgVanillaDur = () => hgParseDur(document.getElementById('hg-vanilla-expiry').value) || { v: 5, u: 'm' };

function hgVanillaNPC(q) {
    const v = [q.number_of_contracts, q.display_number_of_contracts, q.contract_details && q.contract_details.number_of_contracts, q.payout]
        .map(parseFloat).find(x => isFinite(x) && x > 0);
    return v || null;
}

async function hgPopulateVanilla() {
    const strikeSel = document.getElementById('hg-vanilla-strike'), expSel = document.getElementById('hg-vanilla-expiry');
    const prevStrike = strikeSel.value, prevExp = expSel.value;
    let list = null;
    if (optionsWebSocket && optionsWebSocket.readyState === WebSocket.OPEN) list = await hgLoadLimits(marketDropdown.value);
    const entry = list && list.find(e => e.contract_type === 'VANILLALONGCALL');
    const strikes = entry && Array.isArray(entry.barrier_choices) && entry.barrier_choices.length ? entry.barrier_choices.map(String) : ['+0.00'];
    strikeSel.innerHTML = strikes.map(s => `<option value="${s}">${s}${Number(s) === 0 ? ' (at the money)' : ''}</option>`).join('');
    strikeSel.value = strikes.includes(prevStrike) ? prevStrike : (strikes.includes('+0.00') ? '+0.00' : strikes[Math.floor(strikes.length / 2)]);
    const cands = [{ v: 1, u: 'm' }, { v: 3, u: 'm' }, { v: 5, u: 'm' }, { v: 15, u: 'm' }, { v: 30, u: 'm' }, { v: 1, u: 'h' }, { v: 4, u: 'h' }, { v: 1, u: 'd' }, { v: 3, u: 'd' }, { v: 7, u: 'd' }, { v: 30, u: 'd' }];
    let ok = list ? cands.filter(d => hgDurAllowed(list, 'VANILLALONGCALL', d)) : cands;
    if (!ok.length) ok = cands;
    expSel.innerHTML = ok.map(d => `<option value="${d.v}${d.u}">${hgDurLabel(d)}</option>`).join('');
    if ([...expSel.options].some(o => o.value === prevExp)) expSel.value = prevExp;
    if (list && !entry) {
        hgBarrierNote.textContent = 'Deriv does not list Vanilla options for this market. Pick another market.';
        logToConsole('[Hedge] Deriv does not list Vanilla options for this market.', "error-msg");
    }
}
marketDropdown.addEventListener('change', () => { hgQuotes = null; if (hgStrategySelect.value === 'vanilla') hgPopulateVanilla(); });

function hgVanillaEV(prices, n, o) {
    let N = 0, s = 0, s2 = 0, win = 0, m = 0, m2 = 0;
    for (let i = 0; i + n < prices.length; i++) {
        const F = prices[i + n] - prices[i];
        const pay = o.npcC * Math.max(F - o.strikeOff, 0) + o.npcP * Math.max(o.strikeOff - F, 0);
        N++; s += pay; s2 += pay * pay; if (pay > o.prem) win++; m += F; m2 += F * F;
    }
    const mean = s / N, sd = Math.sqrt(Math.max(0, s2 / N - mean * mean)), ev = mean - o.prem;
    return { N, ev, stake: o.prem, evPct: ev / o.prem * 100, z: ev / ((sd / Math.sqrt(Math.max(1, N / n))) || 1),
             pProfit: win / N, move: Math.sqrt(Math.max(0, m2 / N - (m / N) * (m / N))) };
}

async function hgAnalyzeVanilla(sym, hist0, interval0, volRatio) {
    const hist = (await hgGetHistory(sym, 5000)) || hist0;
    const interval = hgTickSecs(hist.times) || interval0;
    if (!hgQuotes || hgQuotes.strat !== 'vanilla' || Date.now() - hgQuotes.time > 20000) {
        hgAdviceEl.textContent = 'Fetching quotes...';
        if (!(await hgRefreshQuotes())) { hgAdviceEl.textContent = 'Could not get Vanilla quotes, so no analysis is available.'; return null; }
    }
    const q = hgQuotes, n = hgDurTicks(q.dur, interval);
    if (hist.prices.length < n * 3 + 100) {
        hgAdviceEl.textContent = `This expiry (${hgDurLabel(q.dur)}, about ${n} ticks) is too long to back-test with the recent ticks I can load. Choose a shorter expiry to get an analysis.`;
        hgShowVerdict('UNKNOWN');
        return null;
    }
    const info = { n, npcC: q.a.npc, npcP: q.b.npc, prem: q.a.q.ask_price + q.b.q.ask_price, strikeOff: parseFloat(hgVanillaStrike()) || 0 };
    const res = hgVanillaEV(hist.prices, n, info);
    const lines = [
        `Break-even: the price must finish more than ${(info.prem / info.npcC).toFixed(2)} points above or ${(info.prem / info.npcP).toFixed(2)} points below the strike. A typical ${hgDurLabel(q.dur)} move has been about ${res.move.toFixed(2)} points.`,
        `Back-test: ${res.N} recent windows. The straddle finished in profit ${hgPct(res.pProfit)} of the time.`,
        `Expected result per run: ${res.ev >= 0 ? '+' : ''}${res.ev.toFixed(2)} on ${res.stake.toFixed(2)} premium (${res.evPct.toFixed(1)}%, confidence z=${res.z.toFixed(1)}).`,
        `Recent volatility is ${volRatio.toFixed(2)}x the longer-run level${volRatio > 1.5 ? ' (elevated, which helps a straddle)' : volRatio < 0.7 ? ' (calm, which hurts a straddle)' : ' (normal)'}.`
    ];
    if (res.N < 300) lines.push('Warning: small sample, treat this loosely.');
    const verdict = hgVerdictOf(res, false, volRatio);
    lines.push(verdict === 'ENTER' ? 'Result: recent moves were large enough to support this straddle, but that can change quickly.'
        : verdict === 'AVOID' ? 'Result: on recent data the premium was more than the average payout. Skip it, or try a different strike or expiry.'
        : 'Result: no clear edge either way; the premium roughly matches what the price has been paying out.');
    hgShowVerdict(verdict);
    hgAdviceEl.innerHTML = lines.map(l => `<div style="margin-bottom:3px;">${l}</div>`).join('');
    hgLastAnalysis = { key: 'vanilla', sym, info, res, interval, verdict };
    return hgLastAnalysis;
}


// =====================================================================
// BULK RISE / FALL
// Modelled on the Deriv Bot "Quick strategy" (Up/Down > Rise/Fall, Contract Type: Both):
// stake per side, an even tick duration, a Trade Cycle counter and three status cards
// (filter, pair mode, entry check). Each cycle buys Rise (CALL) and Fall (PUT) together on
// the same tick - repeated "pairs per tick" times - waits for every leg to settle, then
// (in auto-mode) starts the next cycle.
// A Rise and a Fall on the same entry can never both win, so a Both cycle is only profitable
// when the winning leg pays more than both stakes combined: "Check payout" shows Deriv's
// real quote for that, and the live net / average per cycle shows what actually happened.
// =====================================================================
const btnBuyBRF = document.getElementById('btn-buy-brf');
const btnToggleAutoBRF = document.getElementById('btn-toggle-auto-brf');
const btnQuoteBRF = document.getElementById('btn-brf-quote');
const btnResetBRF = document.getElementById('btn-reset-brf');
const sideSelectBRF = document.getElementById('brf-side-select');
const tradeStakeBRF = document.getElementById('trade-stake-brf');
const tradeDurationBRF = document.getElementById('trade-duration-brf');
const maxTradesBRFInput = document.getElementById('max-trades-brf');
const maxCyclesBRFInput = document.getElementById('max-cycles-brf');
const gapTicksBRFInput = document.getElementById('gap-ticks-brf');
const takeProfitBRFInput = document.getElementById('take-profit-brf');
const stopLossBRFInput = document.getElementById('stop-loss-brf');
const stepFilterBRFCheckbox = document.getElementById('step-filter-brf');
const restartOnErrorBRFCheckbox = document.getElementById('restart-on-error-brf');
const maxErrorsBRFInput = document.getElementById('max-errors-brf');
const loopUntilTargetBRFCheckbox = document.getElementById('loop-until-target-brf');
const brfStatusEl = document.getElementById('brf-status');
const brfFilterEl = document.getElementById('brf-filter');
const brfPairModeEl = document.getElementById('brf-pairmode');
const brfEntryEl = document.getElementById('brf-entry');
const brfCycleEl = document.getElementById('brf-cycle');
const brfLegsEl = document.getElementById('brf-legs');
const brfNetEl = document.getElementById('brf-net');
const brfQuoteEl = document.getElementById('brf-quote');
const brfTrendCanvas = document.getElementById('brf-trend-chart');
const brfTrendCtx = brfTrendCanvas ? brfTrendCanvas.getContext('2d') : null;
const brfTrendMarketEl = document.getElementById('brf-trend-market');
const brfTrendBadgeEl = document.getElementById('brf-trend-badge');
const brfTrendSuggestionEl = document.getElementById('brf-trend-suggestion');

const BRF_INPUTS_LOCKED_WHILE_RUNNING = [
    sideSelectBRF, tradeStakeBRF, tradeDurationBRF, maxTradesBRFInput, maxCyclesBRFInput, gapTicksBRFInput,
    takeProfitBRFInput, stopLossBRFInput, stepFilterBRFCheckbox, restartOnErrorBRFCheckbox, maxErrorsBRFInput,
    loopUntilTargetBRFCheckbox
];

const bulkRfActiveContractIds = new Set();   // every open Bulk Rise/Fall contract
const bulkRfIdToken = new Map();             // contract id -> the cycle (bulkRunId) it belongs to
const brfLimits = {};                        // symbol -> { minTicks, maxTicks, rows } read from Deriv (contracts_for)
const BRF_TREND_MAX_TICKS = 60;
const BRF_TREND_FAST_PERIOD = 5;
const BRF_TREND_SLOW_PERIOD = 20;
let isAutoTradingBRF = false;
let brfCycleOpen = false;       // a cycle has been fired and has not fully settled yet
let brfRunToken = null;         // bulkRunId of the cycle in flight
let brfPendingBuys = 0;         // buy requests sent that have not been answered yet
let brfLegsOpened = 0;          // legs of the current cycle Deriv accepted
let brfCycleErrors = 0;         // legs of the current cycle Deriv rejected
let brfCycleNet = 0;
let brfCycleWins = 0;
let brfCycleLosses = 0;
let brfCycleEntryTimes = new Set(); // entry tick of every settled leg in the cycle (should be ONE value)
let brfCompleted = 0;           // settled cycles in this run
let brfRunNet = 0;              // net P/L of this run (drives Take-Profit / Stop-Loss)
let brfGapRemaining = 0;
let brfFailedCyclesInRow = 0;
let brfWatchdog = null;
let brfStopReason = '';
let brfLastDurationNote = '';
let brfStats = { cycles: 0, cyclesUp: 0, legsWon: 0, legsLost: 0, net: 0 };
let brfTrendSymbol = null;
let brfTrendPrices = [];

const brfMoney = (v) => `${v < 0 ? '-' : '+'}$${Math.abs(v).toFixed(2)}`;
const brfWsOpen = () => !!(optionsWebSocket && optionsWebSocket.readyState === WebSocket.OPEN);

function brfTrendSnapshot() {
    if (brfTrendPrices.length < BRF_TREND_SLOW_PERIOD) {
        return { direction: 'waiting', badge: 'WAITING FOR TICKS' };
    }
    const fast = sma(brfTrendPrices, BRF_TREND_FAST_PERIOD);
    const slow = sma(brfTrendPrices, BRF_TREND_SLOW_PERIOD);
    const recentMove = brfTrendPrices[brfTrendPrices.length - 1] - brfTrendPrices[brfTrendPrices.length - 6];
    const windowRange = Math.max(...brfTrendPrices.slice(-BRF_TREND_SLOW_PERIOD))
        - Math.min(...brfTrendPrices.slice(-BRF_TREND_SLOW_PERIOD));
    const deadband = windowRange * 0.02;
    if (fast - slow > deadband && recentMove > 0) return { direction: 'up', badge: 'UPWARD TREND' };
    if (slow - fast > deadband && recentMove < 0) return { direction: 'down', badge: 'DOWNWARD TREND' };
    return { direction: 'neutral', badge: 'NO CLEAR TREND' };
}

function brfUpdateTrendReadout() {
    const trend = brfTrendSnapshot();
    if (brfTrendMarketEl) {
        brfTrendMarketEl.textContent = `${brfTrendSymbol || marketDropdown.value || 'Waiting for market'} - ${brfTrendPrices.length} recent ticks`;
    }
    if (brfTrendBadgeEl) {
        brfTrendBadgeEl.textContent = trend.badge;
        brfTrendBadgeEl.className = `brf-trend-badge${trend.direction === 'up' ? ' is-up' : trend.direction === 'down' ? ' is-down' : ''}`;
    }
    if (brfTrendSuggestionEl) {
        if (trend.direction === 'waiting') {
            brfTrendSuggestionEl.textContent = `Collecting ticks (${brfTrendPrices.length}/${BRF_TREND_SLOW_PERIOD}); no trend suggestion yet.`;
        } else if (trend.direction === 'up') {
            brfTrendSuggestionEl.textContent = `Short-term upward trend - Rise bias. Current pair mode: ${brfPairLabel()}; this suggestion does not change it.`;
        } else if (trend.direction === 'down') {
            brfTrendSuggestionEl.textContent = `Short-term downward trend - Fall bias. Current pair mode: ${brfPairLabel()}; this suggestion does not change it.`;
        } else {
            brfTrendSuggestionEl.textContent = `No clear short-term direction. Current pair mode: ${brfPairLabel()}; consider waiting for a clearer move.`;
        }
    }
}

function brfTrendOnTick(price, symbol) {
    if (!Number.isFinite(price)) return;
    const tickSymbol = symbol || marketDropdown.value || null;
    if (tickSymbol !== brfTrendSymbol) {
        brfTrendSymbol = tickSymbol;
        brfTrendPrices = [];
    }
    brfTrendPrices.push(price);
    if (brfTrendPrices.length > BRF_TREND_MAX_TICKS) brfTrendPrices.shift();
    brfUpdateTrendReadout();
    if (activeTabId === 'tab-bulk-rf') brfDrawTrendChart();
}

function brfResetTrend() {
    brfTrendSymbol = marketDropdown.value || null;
    brfTrendPrices = [];
    brfUpdateTrendReadout();
    brfDrawTrendChart();
}

function brfDrawTrendChart() {
    if (!brfTrendCtx || !brfTrendCanvas) return;
    const dpr = window.devicePixelRatio || 1;
    const width = brfTrendCanvas.clientWidth || 320;
    const height = brfTrendCanvas.clientHeight || 210;
    if (brfTrendCanvas.width !== width * dpr || brfTrendCanvas.height !== height * dpr) {
        brfTrendCanvas.width = width * dpr;
        brfTrendCanvas.height = height * dpr;
    }
    const ctx = brfTrendCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const pad = { top: 12, right: 74, bottom: 10, left: 8 };
    const plotWidth = width - pad.left - pad.right;
    const plotHeight = height - pad.top - pad.bottom;
    const prices = brfTrendPrices;
    const css = getComputedStyle(document.documentElement);
    const gridColor = css.getPropertyValue('--border-color').trim() || 'rgba(255,255,255,0.12)';
    const priceColor = css.getPropertyValue('--accent-blue').trim() || '#4d8dff';

    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
        const y = pad.top + (plotHeight / 3) * i;
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(pad.left + plotWidth, y);
        ctx.stroke();
    }
    if (prices.length < 2 || plotWidth <= 0 || plotHeight <= 0) {
        ctx.fillStyle = css.getPropertyValue('--text-secondary').trim() || '#9aa4b2';
        ctx.fillText('Waiting for live ticks...', pad.left + 6, pad.top + 18);
        return;
    }

    let min = Math.min(...prices);
    let max = Math.max(...prices);
    const margin = (max - min) * 0.08 || Math.max(Math.abs(max) * 0.0001, 0.000001);
    min -= margin;
    max += margin;
    const range = max - min;
    const xFor = i => pad.left + (i / (prices.length - 1)) * plotWidth;
    const yFor = value => pad.top + plotHeight - ((value - min) / range) * plotHeight;
    for (let i = 0; i <= 3; i++) {
        const value = max - (range / 3) * i;
        ctx.fillStyle = css.getPropertyValue('--text-secondary').trim() || '#9aa4b2';
        ctx.fillText(rfFmt(value), pad.left + plotWidth + 5, pad.top + (plotHeight / 3) * i + 3);
    }

    const drawSeries = (values, color, lineWidth) => {
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        let started = false;
        values.forEach((value, i) => {
            if (value === null) return;
            if (!started) { ctx.moveTo(xFor(i), yFor(value)); started = true; }
            else ctx.lineTo(xFor(i), yFor(value));
        });
        ctx.stroke();
    };
    const trend = brfTrendSnapshot();
    const trendColor = trend.direction === 'up'
        ? css.getPropertyValue('--accent-green').trim() || '#1fd8a4'
        : trend.direction === 'down' ? css.getPropertyValue('--accent-red').trim() || '#f2455f' : priceColor;
    drawSeries(prices, trendColor, 2);
    drawSeries(prices.map((_, i) => i + 1 >= BRF_TREND_FAST_PERIOD
        ? sma(prices.slice(0, i + 1), BRF_TREND_FAST_PERIOD) : null), '#4d8dff', 1.5);
    drawSeries(prices.map((_, i) => i + 1 >= BRF_TREND_SLOW_PERIOD
        ? sma(prices.slice(0, i + 1), BRF_TREND_SLOW_PERIOD) : null), 'rgba(255,255,255,0.55)', 1.5);
}

function brfIsStepIndex() {
    const value = marketDropdown.value || '';
    const opt = marketDropdown.selectedOptions && marketDropdown.selectedOptions[0];
    return /^stp/i.test(value) || /step\s*index/i.test(opt ? opt.textContent : '');
}
function brfFilterPass() {
    return !(stepFilterBRFCheckbox && stepFilterBRFCheckbox.checked) || brfIsStepIndex();
}
function brfMarketLabel() {
    if (brfIsStepIndex()) return 'STEP INDEX';
    const opt = marketDropdown.selectedOptions && marketDropdown.selectedOptions[0];
    return ((opt && opt.textContent) || 'NO MARKET').toUpperCase();
}
function brfSide() { return sideSelectBRF ? sideSelectBRF.value : 'BOTH'; }
function brfContractTypes() {
    const side = brfSide();
    return side === 'RISE' ? ['CALL'] : side === 'FALL' ? ['PUT'] : ['CALL', 'PUT'];
}
function brfPairLabel() {
    const side = brfSide();
    return side === 'RISE' ? 'RISE ONLY' : side === 'FALL' ? 'FALL ONLY' : 'RISE + FALL';
}
function brfMaxCycles() { return Math.max(1, parseInt(maxCyclesBRFInput.value, 10) || 1); }
function brfPairs() { return Math.min(100, Math.max(1, parseInt(maxTradesBRFInput.value, 10) || 1)); }

// Duration: sent exactly as typed. It is only changed if it falls outside what Deriv allows for this
// market (read from contracts_for). It is never rounded up to an even number or padded to a guessed minimum,
// because that silently made trades run longer than the ticks you set.
function brfDuration() {
    const known = brfLimits[marketDropdown.value];
    const typed = parseInt(tradeDurationBRF.value, 10);
    const lo = (known && known.minTicks) || 1;
    const hi = (known && known.maxTicks) || 10;
    let n = Number.isFinite(typed) ? typed : Math.max(lo, 2);
    n = Math.min(hi, Math.max(lo, n));
    if (n !== typed) {
        tradeDurationBRF.value = n;
        const note = `${Number.isFinite(typed) ? typed : 'blank'}->${n}@${marketDropdown.value}`;
        if (note !== brfLastDurationNote) {
            brfLastDurationNote = note;
            logToConsole(`[Bulk Rise/Fall] Duration set to ${n} ticks (this market allows ${lo}-${hi}).`, "system-msg");
        }
    }
    return n;
}

// --- Deriv's real duration limits for Rise/Fall on this market ---
async function brfLoadLimits(symbol) {
    if (!symbol || !brfWsOpen()) return null;
    if (brfLimits[symbol] !== undefined) return brfLimits[symbol];
    const list = await hgLoadLimits(symbol);
    if (!Array.isArray(list)) return (brfLimits[symbol] = {});
    const rows = list.filter(e => e.contract_type === 'CALL' || e.contract_type === 'PUT');
    let minTicks = null, maxTicks = null;
    rows.forEach(e => {
        const mn = hgParseDur(e.min_contract_duration), mx = hgParseDur(e.max_contract_duration);
        if (mn && mn.u === 't') {
            minTicks = minTicks === null ? mn.v : Math.min(minTicks, mn.v);
            if (mx && mx.u === 't') maxTicks = Math.max(maxTicks || 0, mx.v);
        }
    });
    brfLimits[symbol] = { minTicks, maxTicks, rows: rows.length };
    if (!rows.length) {
        logToConsole(`[Bulk Rise/Fall] Deriv does not list Rise/Fall (CALL/PUT) for ${symbol}.`, "error-msg");
    } else if (minTicks === null) {
        logToConsole(`[Bulk Rise/Fall] ${symbol}: Rise/Fall is not offered in ticks here (Deriv lists it by time only). Use the Rise/Fall Signal tab with minutes instead.`, "error-msg");
    } else {
        logToConsole(`[Bulk Rise/Fall] ${symbol}: Rise/Fall allows ${minTicks}-${maxTicks || '?'} ticks.`, "system-msg");
    }
    return brfLimits[symbol];
}

// --- live payout check: real proposals for the Rise and Fall legs ---
async function brfProposal(type, stake, duration, symbol) {
    for (let attempt = 0; attempt < 2; attempt++) {
        const symKey = hgProposalStyle === 0 ? 'underlying_symbol' : 'symbol';
        const r = await hgProposal({
            proposal: 1, amount: stake, basis: 'stake', contract_type: type,
            currency: currencyText.textContent || 'USD',
            duration, duration_unit: 't', [symKey]: symbol
        });
        if (r.proposal) return r;
        if (attempt === 0 && r.error && /symbol|underlying|additional|unrecogni|schema/i.test(r.error.message || '')) {
            hgProposalStyle = 1 - hgProposalStyle;
            continue;
        }
        return r;
    }
}

async function brfCheckPayout() {
    if (!brfWsOpen()) {
        logToConsole("Error: Real-time stream must be connected before checking a payout.", "error-msg");
        return;
    }
    const symbol = marketDropdown.value;
    const stake = parseFloat(tradeStakeBRF.value);
    if (!symbol || !(stake > 0)) {
        logToConsole("[Bulk Rise/Fall] Pick a market and enter a stake first.", "error-msg");
        return;
    }
    setButtonLoading(btnQuoteBRF, true, 'Checking...');
    try {
        await brfLoadLimits(symbol);
        const duration = brfDuration();
        const types = brfContractTypes();
        const results = await Promise.all(types.map(t => brfProposal(t, stake, duration, symbol)));
        const failed = results.findIndex(r => !r || !r.proposal);
        if (failed !== -1) {
            const msg = (results[failed] && results[failed].error && results[failed].error.message) || 'no quote returned';
            brfQuoteEl.textContent = `Deriv rejected the ${types[failed] === 'CALL' ? 'Rise' : 'Fall'} quote: ${msg}`;
            brfQuoteEl.className = 'error-msg';
            logToConsole(`[Bulk Rise/Fall] Quote rejected (${duration} ticks, $${stake.toFixed(2)}): ${msg}`, "error-msg");
            return;
        }
        const quotes = results.map((r, i) => {
            const ask = parseFloat(r.proposal.ask_price) || stake;
            const payout = parseFloat(r.proposal.payout) || 0;
            return { type: types[i], ask, payout, pct: ask > 0 ? (payout - ask) / ask * 100 : 0 };
        });
        const name = (q) => q.type === 'CALL' ? 'Rise' : 'Fall';
        const legsText = quotes.map(q => `${name(q)} pays $${q.payout.toFixed(2)} (+${q.pct.toFixed(1)}%)`).join(' | ');
        if (quotes.length === 2) {
            const cost = quotes[0].ask + quotes[1].ask;
            const nets = quotes.map(q => q.payout - cost);
            const worst = Math.min(...nets), best = Math.max(...nets);
            const range = Math.abs(best - worst) < 0.005 ? brfMoney(best) : `${brfMoney(worst)} to ${brfMoney(best)}`;
            brfQuoteEl.textContent = `${legsText}. Cost per pair $${cost.toFixed(2)}, so a pair where one leg wins nets ${range}.`;
            brfQuoteEl.className = best > 0 ? 'success-msg' : 'error-msg';
            if (best <= 0) {
                logToConsole(`[Bulk Rise/Fall] Heads up: with Both sides, only one leg can win and it pays less than the $${cost.toFixed(2)} you spend on the pair, so every pair that settles with one winner is a net loss of ${brfMoney(best)} or worse.`, "error-msg");
            }
        } else {
            const q = quotes[0];
            const breakEven = q.payout > 0 ? q.ask / q.payout * 100 : 0;
            brfQuoteEl.textContent = `${legsText}. You need to win ${breakEven.toFixed(1)}% of trades just to break even.`;
            brfQuoteEl.className = 'system-msg';
        }
        logToConsole(`[Bulk Rise/Fall] Payout check (${duration} ticks, $${stake.toFixed(2)} per side): ${legsText}.`, "system-msg");
    } finally {
        setButtonLoading(btnQuoteBRF, false);
        brfRender();
    }
}

// --- status panel ---
function brfEntryState() {
    if (!brfWsOpen()) return ['ENTRY CHECK: STREAM OFFLINE', 'bad'];
    if (isTradingLocked()) return ['ENTRY CHECK: LOCKED (SESSION)', 'bad'];
    if (!brfFilterPass()) return ['ENTRY CHECK: WRONG MARKET', 'bad'];
    if (brfCycleOpen) return ['ENTRY CHECK: ANALYSING', 'warn'];
    if (isAutoTradingBRF && brfGapRemaining > 0) {
        return [`ENTRY CHECK: WAIT ${brfGapRemaining} TICK${brfGapRemaining > 1 ? 'S' : ''}`, 'warn'];
    }
    return [isAutoTradingBRF ? 'ENTRY CHECK: READY ON NEXT TICK' : 'ENTRY CHECK: READY', 'ok'];
}

function brfRender() {
    if (!brfStatusEl) return;
    const market = brfMarketLabel();
    let status, statusClass;
    if (!brfWsOpen()) { status = 'OFFLINE - connect the stream'; statusClass = 'system-msg'; }
    else if (brfCycleOpen) { status = `CYCLE ${brfCompleted + 1} SETTLING - ${market} / ${brfPairLabel()}`; statusClass = 'system-msg'; }
    else if (isAutoTradingBRF) { status = `RUNNING - ${market} / ${brfPairLabel()}`; statusClass = 'success-msg'; }
    else if (brfStopReason) { status = `STOPPED - ${brfStopReason}`; statusClass = 'error-msg'; }
    else { status = `READY - ${market} / ${brfPairLabel()}`; statusClass = 'success-msg'; }
    brfStatusEl.textContent = status;
    brfStatusEl.className = statusClass;

    const filterOn = stepFilterBRFCheckbox && stepFilterBRFCheckbox.checked;
    let filterText, filterClass;
    if (!filterOn) { filterText = 'STEP INDEX FILTER: OFF'; filterClass = 'warn'; }
    else if (!marketDropdown.value) { filterText = 'STEP INDEX FILTER: ACTIVE'; filterClass = 'warn'; }
    else if (brfIsStepIndex()) { filterText = 'STEP INDEX FILTER: ACTIVE'; filterClass = 'ok'; }
    else { filterText = 'STEP INDEX FILTER: BLOCKED (NOT A STEP INDEX)'; filterClass = 'bad'; }
    brfFilterEl.textContent = filterText;
    brfFilterEl.className = `brf-chip ${filterClass}`;

    brfPairModeEl.textContent = `PAIR MODE: ${brfPairLabel()}`;
    brfPairModeEl.className = 'brf-chip ok';

    const [entryText, entryClass] = brfEntryState();
    brfEntryEl.textContent = entryText;
    brfEntryEl.className = `brf-chip ${entryClass}`;

    const loopMode = loopUntilTargetBRFCheckbox && loopUntilTargetBRFCheckbox.checked;
    brfCycleEl.textContent = loopMode ? `${brfCompleted} (until session target)` : `${brfCompleted} / ${brfMaxCycles()}`;

    brfLegsEl.textContent = `${brfStats.legsWon} / ${brfStats.legsLost}`;
    const avg = brfStats.cycles ? brfStats.net / brfStats.cycles : 0;
    brfNetEl.textContent = `${brfMoney(brfStats.net)} (avg ${brfMoney(avg)} / cycle, ${brfStats.cyclesUp} of ${brfStats.cycles} cycles in profit)`;
    brfNetEl.className = brfStats.net > 0 ? 'success-msg' : brfStats.net < 0 ? 'error-msg' : 'system-msg';
    brfUpdateTrendReadout();
    brfDrawTrendChart();
}

// --- firing a cycle ---
function brfFireCycle(isManual) {
    if (isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        return false;
    }
    if (!brfWsOpen()) {
        logToConsole("Error: Real-time stream must be connected before running trades.", "error-msg");
        return false;
    }
    if (brfCycleOpen) {
        if (isManual) logToConsole("[Bulk Rise/Fall] The previous cycle is still settling - wait for it to finish.", "system-msg");
        return false;
    }
    const symbol = marketDropdown.value;
    if (!symbol) {
        logToConsole("[Bulk Rise/Fall] Pick a market first.", "error-msg");
        return false;
    }
    if (!brfFilterPass()) {
        logToConsole("[Bulk Rise/Fall] Step Index filter is on and the selected market is not a Step Index. Pick one (e.g. Step Index 100) or untick the filter.", "error-msg");
        brfRender();
        return false;
    }
    const stake = parseFloat(tradeStakeBRF.value);
    if (!(stake > 0)) {
        logToConsole("[Bulk Rise/Fall] Enter a stake above 0.", "error-msg");
        return false;
    }
    const duration = brfDuration();
    const types = brfContractTypes();
    const pairs = brfPairs();
    const legs = pairs * types.length;
    const currency = currencyText.textContent || "USD";
    const token = "BULK_RF_" + Date.now();

    challengeBatchExpectedCounts[token] = legs;
    batchSyncExpected[token] = legs;

    // Serialize each side once; the hot loop below is nothing but socket sends.
    const payloads = types.map(contractType => JSON.stringify({
        "buy": 1,
        "price": stake,
        "subscribe": 1,
        "parameters": {
            "amount": stake,
            "basis": "stake",
            "contract_type": contractType,
            "currency": currency,
            "duration": duration,
            "duration_unit": "t",
            "underlying_symbol": symbol
        },
        "passthrough": { "bulkRunId": token }
    }));

    brfCycleOpen = true;
    brfRunToken = token;
    brfPendingBuys = legs;
    brfLegsOpened = 0;
    brfCycleErrors = 0;
    brfCycleNet = 0;
    brfCycleWins = 0;
    brfCycleLosses = 0;
    brfCycleEntryTimes = new Set();
    brfCd = { token, duration, entryEpoch: null, cycleNo: brfCompleted + 1 };
    brfCdRender();

    const sendStart = performance.now();
    for (let i = 0; i < pairs; i++) {
        for (const payload of payloads) optionsWebSocket.send(payload);
    }
    const sendMs = (performance.now() - sendStart).toFixed(1);

    // If a receipt or settlement never arrives, release the cycle instead of freezing auto-mode forever.
    clearTimeout(brfWatchdog);
    brfWatchdog = setTimeout(() => {
        if (brfCycleOpen && brfRunToken === token) {
            logToConsole(`[Bulk Rise/Fall] Cycle ${brfCompleted + 1} did not report back in time - releasing it.`, "error-msg");
            brfCompleteCycle();
        }
    }, duration * 3000 + 20000);

    const what = types.length === 2 ? `${pairs} Rise + ${pairs} Fall` : `${pairs} ${types[0] === 'CALL' ? 'Rise' : 'Fall'}`;
    logToConsole(`[${token}] ${isManual ? 'Manual' : 'Auto'} cycle ${brfCompleted + 1}: fired ${what} (${legs} contract${legs > 1 ? 's' : ''}, $${stake.toFixed(2)} each, ${duration} ticks) on this tick. (send loop ${sendMs} ms)`, "success-msg");
    brfRender();
    return true;
}

// --- live tick countdown for the cycle in flight ---
// Deriv's entry tick is the first tick AFTER the buy is accepted; the contract then runs N more ticks.
// So a "2 tick" trade is: wait for entry tick -> tick 1 -> tick 2 (exit) -> Deriv confirms the result.
const brfCountdownEl = document.getElementById('brf-countdown');
let brfCd = null;                 // { token, duration, entryEpoch, cycleNo }
let brfCdEpochs = [];             // recent tick epochs seen on the stream
let brfCdLastText = '';

function brfCdSet(text, cls) {
    if (!brfCountdownEl) return;
    brfCountdownEl.textContent = text;
    brfCountdownEl.className = cls || 'system-msg';
}
function brfCdRender() {
    if (!brfCountdownEl) return;
    if (!brfCd) return;
    if (!brfCd.entryEpoch) {
        brfCdSet('Cycle fired - waiting for the entry tick...', 'system-msg');
        return;
    }
    const n = brfCd.duration;
    const seen = Math.min(n, brfCdEpochs.filter(e => e > brfCd.entryEpoch).length);
    const left = n - seen;
    if (left > 0) {
        brfCdSet(`Entry tick locked | tick ${seen} of ${n} | ${left} tick${left > 1 ? 's' : ''} left`, 'success-msg');
    } else {
        brfCdSet(`Exit tick reached (${n} of ${n}) - waiting for Deriv to settle...`, 'system-msg');
    }
    const t = brfCountdownEl.textContent;
    if (t !== brfCdLastText) { brfCdLastText = t; }
}
function brfCdTick(epoch) {
    if (!Number.isFinite(epoch)) return;
    brfCdEpochs.push(epoch);
    if (brfCdEpochs.length > 30) brfCdEpochs.shift();
    if (brfCd && brfCycleOpen) brfCdRender();
}
function brfCdContract(contract) {
    if (!brfCd || !brfCycleOpen || brfCd.entryEpoch) return;
    if (bulkRfIdToken.get(contract.contract_id) !== brfCd.token) return;
    const e = parseInt(contract.entry_tick_time, 10);
    if (Number.isFinite(e) && e > 0) {
        brfCd.entryEpoch = e;
        brfCdRender();
    }
}

let brfDurationChecked = null;
function brfOnReceipt(contractId, token, shortcode) {
    // Confirm Deriv accepted the same tick count the tool sent (once per cycle).
    if (brfCd && token === brfRunToken && brfDurationChecked !== token) {
        const m = /_(\d+)T_/.exec(String(shortcode || ''));
        if (m) {
            brfDurationChecked = token;
            const got = parseInt(m[1], 10);
            if (got === brfCd.duration) logToConsole(`[Bulk Rise/Fall] Verified: tool sent ${brfCd.duration} ticks and Deriv accepted ${got} ticks.`, "success-msg");
            else logToConsole(`[Bulk Rise/Fall] MISMATCH: tool sent ${brfCd.duration} ticks but Deriv accepted ${got}.`, "error-msg");
        }
    }
    bulkRfActiveContractIds.add(contractId);
    bulkRfIdToken.set(contractId, token);
    if (brfCycleOpen && token === brfRunToken) {
        brfPendingBuys = Math.max(0, brfPendingBuys - 1);
        brfLegsOpened++;
    }
}

function brfHandleBuyError(incoming) {
    const token = incoming.echo_req.passthrough.bulkRunId;
    // A rejected leg will never settle: shrink what the trackers wait for so the batch can still close out.
    if (challengeBatchExpectedCounts[token] !== undefined) {
        challengeBatchExpectedCounts[token] -= 1;
        if (challengeBatchExpectedCounts[token] <= 0) delete challengeBatchExpectedCounts[token];
    }
    if (batchSyncExpected[token] !== undefined) {
        batchSyncExpected[token] -= 1;
        if (batchSyncExpected[token] <= 0) delete batchSyncExpected[token];
    }
    if (brfCycleOpen && token === brfRunToken) {
        brfPendingBuys = Math.max(0, brfPendingBuys - 1);
        brfCycleErrors++;
    }
    if (isAutoTradingBRF && !(restartOnErrorBRFCheckbox && restartOnErrorBRFCheckbox.checked)) {
        brfStop(`a buy was rejected (${incoming.error.message})`);
    }
    brfMaybeFinishCycle();
}

function brfOnSettled(contract) {
    const id = contract.contract_id;
    const token = bulkRfIdToken.get(id);
    bulkRfActiveContractIds.delete(id);
    bulkRfIdToken.delete(id);
    const profit = parseFloat(contract.profit);
    const p = Number.isFinite(profit) ? profit : 0;
    const won = contract.status === 'won';
    brfStats.net += p;
    if (won) brfStats.legsWon++; else brfStats.legsLost++;
    if (brfCycleOpen && token === brfRunToken) {
        brfCycleNet += p;
        if (won) brfCycleWins++; else brfCycleLosses++;
        if (contract.entry_tick_time) brfCycleEntryTimes.add(contract.entry_tick_time);
        const tc = contract.tick_count || contract.tick_stream && contract.tick_stream.length;
        if (brfStats.legsWon + brfStats.legsLost <= 4) {
            logToConsole(`[Bulk Rise/Fall] Leg ${id}: entry tick ${contract.entry_tick_time || '?'} -> exit tick ${contract.exit_tick_time || '?'} (${tc || '?'} ticks), ${won ? 'won' : 'lost'}.`, "system-msg");
        }
    }
    brfMaybeFinishCycle();
    brfRender();
}

function brfMaybeFinishCycle() {
    if (!brfCycleOpen || brfPendingBuys > 0) return;
    for (const [, token] of bulkRfIdToken) {
        if (token === brfRunToken) return; // a leg of this cycle is still open
    }
    brfCompleteCycle();
}

function brfCompleteCycle() {
    if (!brfCycleOpen) return;
    clearTimeout(brfWatchdog);
    brfWatchdog = null;
    brfCycleOpen = false;
    if (brfCd) brfCdSet(`Cycle ${brfCd.cycleNo} settled`, 'success-msg');
    brfCd = null;
    brfGapRemaining = Math.max(0, parseInt(gapTicksBRFInput.value, 10) || 0);

    if (brfCycleEntryTimes.size > 1) {
        logToConsole(`[Bulk Rise/Fall] Warning: this cycle's legs entered on ${brfCycleEntryTimes.size} different ticks (the buys reached Deriv across a tick boundary), so they did not share one entry price and may both win or both lose.`, "error-msg");
    }
    if (brfLegsOpened > 0) {
        brfCompleted++;
        brfRunNet += brfCycleNet;
        brfStats.cycles++;
        if (brfCycleNet > 0) brfStats.cyclesUp++;
        brfFailedCyclesInRow = 0;
        logToConsole(`[Bulk Rise/Fall] Cycle ${brfCompleted} settled: ${brfCycleWins} won / ${brfCycleLosses} lost${brfCycleErrors ? ` / ${brfCycleErrors} rejected` : ''}, net ${brfMoney(brfCycleNet)}. Run total ${brfMoney(brfRunNet)}.`,
            brfCycleNet > 0 ? "success-msg" : brfCycleNet < 0 ? "error-msg" : "system-msg");
    } else {
        brfFailedCyclesInRow++;
        logToConsole(`[Bulk Rise/Fall] Cycle failed - none of its ${brfCycleErrors || 'buy'} request(s) opened a contract (${brfFailedCyclesInRow} in a row).`, "error-msg");
    }

    if (isAutoTradingBRF) {
        const tp = parseFloat(takeProfitBRFInput.value) || 0;
        const sl = parseFloat(stopLossBRFInput.value) || 0;
        const maxErrors = Math.max(1, parseInt(maxErrorsBRFInput.value, 10) || 1);
        const loopMode = loopUntilTargetBRFCheckbox && loopUntilTargetBRFCheckbox.checked;
        if (tp > 0 && brfRunNet >= tp) brfStop(`take-profit hit (${brfMoney(brfRunNet)})`);
        else if (sl > 0 && brfRunNet <= -sl) brfStop(`stop-loss hit (${brfMoney(brfRunNet)})`);
        else if (brfFailedCyclesInRow >= maxErrors) brfStop(`${brfFailedCyclesInRow} failed cycles in a row`);
        else if (!loopMode && brfCompleted >= brfMaxCycles()) brfStop(`max cycles reached (${brfCompleted}/${brfMaxCycles()})`);
    }
    brfRender();
}

// Stream dropped: open legs will never report, so forget them.
function brfAbortCycle() {
    clearTimeout(brfWatchdog);
    brfWatchdog = null;
    brfCycleOpen = false;
    brfCd = null;
    brfCdSet('Stream dropped - cycle released', 'error-msg');
    brfPendingBuys = 0;
    bulkRfActiveContractIds.clear();
    bulkRfIdToken.clear();
    brfResetTrend();
    brfRender();
}

// --- auto-mode ---
function handleBulkRfTick() {
    if (!isAutoTradingBRF) return;
    if (brfCycleOpen) { brfRender(); return; }
    if (brfGapRemaining > 0) {   // skip exactly N ticks, then fire on the next one
        brfGapRemaining--;
        brfRender();
        return;
    }
    brfFireCycle(false);
}

function brfStop(reason) {
    brfStopReason = reason;
    logToConsole(`[Bulk Rise/Fall] Auto-mode stopped - ${reason}.`, "system-msg");
    toggleAutoBRF(false);
}

function toggleAutoBRF(state) {
    if (!btnToggleAutoBRF) return;
    if (state && isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        return;
    }
    if (state && !brfWsOpen()) {
        logToConsole("Error: Real-time stream must be connected before running trades.", "error-msg");
        return;
    }
    if (state && !brfFilterPass()) {
        logToConsole("[Bulk Rise/Fall] Step Index filter is on and the selected market is not a Step Index. Pick one (e.g. Step Index 100) or untick the filter.", "error-msg");
        brfRender();
        return;
    }
    if (state && !canStartLoopMode(loopUntilTargetBRFCheckbox, "Bulk Rise/Fall")) return;
    const wasRunning = isAutoTradingBRF;
    isAutoTradingBRF = state;
    btnToggleAutoBRF.textContent = state ? "Stop Bulk Rise/Fall" : "Start Bulk Rise/Fall";
    btnToggleAutoBRF.classList.toggle('stream-active', state);
    BRF_INPUTS_LOCKED_WHILE_RUNNING.forEach(el => { if (el) el.disabled = state; });
    if (btnBuyBRF) btnBuyBRF.disabled = state || !brfWsOpen();

    if (state) {
        brfStopReason = '';
        brfCompleted = 0;
        brfRunNet = 0;
        brfGapRemaining = 0;
        brfFailedCyclesInRow = 0;
        brfLoadLimits(marketDropdown.value).then(() => { if (isAutoTradingBRF) brfDuration(); });
        const loopMode = loopUntilTargetBRFCheckbox && loopUntilTargetBRFCheckbox.checked;
        logToConsole(`Bulk Rise/Fall Started: ${brfPairLabel()}, ${brfPairs()} pair(s) per cycle, $${(parseFloat(tradeStakeBRF.value) || 0).toFixed(2)} per side, ${loopMode ? 'until the session target is hit' : `up to ${brfMaxCycles()} cycles`}. Firing the first cycle on the next tick...`, "success-msg");
    } else if (wasRunning) {
        logToConsole("Bulk Rise/Fall Stopped." + (brfCycleOpen ? " The cycle in flight will still settle." : ""));
    }
    brfRender();
}

function brfResetStats() {
    brfStats = { cycles: 0, cyclesUp: 0, legsWon: 0, legsLost: 0, net: 0 };
    brfCompleted = 0;
    brfRunNet = 0;
    brfStopReason = '';
    brfQuoteEl.textContent = 'Not checked yet';
    brfQuoteEl.className = 'system-msg';
    logToConsole("[Bulk Rise/Fall] Stats reset.");
    brfRender();
}

// --- wiring ---
if (btnBuyBRF) btnBuyBRF.addEventListener('click', () => brfFireCycle(true));
if (btnToggleAutoBRF) btnToggleAutoBRF.addEventListener('click', () => toggleAutoBRF(!isAutoTradingBRF));
if (btnQuoteBRF) btnQuoteBRF.addEventListener('click', brfCheckPayout);
if (btnResetBRF) btnResetBRF.addEventListener('click', brfResetStats);
[sideSelectBRF, stepFilterBRFCheckbox, maxCyclesBRFInput, loopUntilTargetBRFCheckbox].forEach(el => {
    if (el) el.addEventListener('change', brfRender);
});
if (tradeDurationBRF) tradeDurationBRF.addEventListener('change', () => { if (brfWsOpen()) brfDuration(); });
marketDropdown.addEventListener('change', () => {
    brfResetTrend();
    brfRender();
    if (brfWsOpen() && marketDropdown.value) brfLoadLimits(marketDropdown.value);
});
document.querySelectorAll('.tab-btn[data-target="tab-bulk-rf"]').forEach(button => {
    button.addEventListener('click', () => {
        brfUpdateTrendReadout();
        brfDrawTrendChart();
    });
});
window.addEventListener('resize', brfDrawTrendChart);
brfRender();
// Keep the status cards fresh (market loaded, session lock, stream state) while this tab is open.
setInterval(() => { if (activeTabId === 'tab-bulk-rf') brfRender(); }, 1000);


// =====================================================================
// COUNTER-TREND RUNS (was Run Flip)  +  EVEN/ODD MARTINGALE (was Parity Beast)
// Ported from the Deriv Bot XML strategies "Only Ups strategy" and "Tuomoke beast v1.5",
// then upgraded: one-contract-at-a-time gating, take-profit / stop-loss, loss-streak and
// max-stake limits, real payout checks, live status panels, and full hooks into the shared
// ledger, Session Tracker, Challenge Mode and the global halt.
// =====================================================================
const pkEl = (id) => document.getElementById(id);
const pkMoney = (v) => `${v < 0 ? '-' : '+'}$${Math.abs(v).toFixed(2)}`;
const pkRound2 = (v) => Math.round(v * 100) / 100;
const pkCeil2 = (v) => Math.ceil(v * 100 - 1e-9) / 100;
const pkClamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const pkWsOpen = () => !!(optionsWebSocket && optionsWebSocket.readyState === WebSocket.OPEN);
const pkNum = (id, fallback) => { const el = pkEl(id); const v = el ? parseFloat(el.value) : NaN; return Number.isFinite(v) ? v : fallback; };
let pkSeq = 0;
function pkNewToken(prefix, auto) { return `${prefix}${auto ? 'A' : 'M'}_${Date.now()}_${++pkSeq}`; }

function pkSetText(id, text, cls) {
    const el = pkEl(id);
    if (!el) return;
    el.textContent = text;
    if (cls !== undefined) el.className = cls;
}
// A button handler that can never fail silently: any error lands in the Log panel.
function pkSafe(label, fn) {
    return (...args) => {
        const report = (e) => { logToConsole(`[${label}] Error: ${e && e.message ? e.message : e}`, "error-msg"); console.error(e); };
        try { const r = fn(...args); if (r && typeof r.catch === 'function') r.catch(report); } catch (e) { report(e); }
    };
}
// Explains why the buttons look dead (they only unlock once the stream is live and no lock is active).
function pkSetHint(id, open, locked) {
    const el = pkEl(id);
    if (!el) return;
    let msg = '';
    if (!open) msg = 'Buttons are locked until the live stream is on: Connect, pick your account, then press Stream Digits.';
    else if (locked) msg = 'Buttons are locked by your Session Tracker / Challenge Mode until the next window opens.';
    el.textContent = msg;
    el.style.display = msg ? 'block' : 'none';
}

function pkSetChip(id, text, cls) {
    const el = pkEl(id);
    if (!el) return;
    el.textContent = text;
    el.className = `tk-chip ${cls || ''}`.trim();
}

// One single-contract buy, tagged so the receipt / settlement can be routed back to its tab.
function pkBuy(prefix, auto, contractType, stake, ticks) {
    const token = pkNewToken(prefix, auto);
    challengeBatchExpectedCounts[token] = 1;   // lets the Session Tracker / Challenge Mode count it
    optionsWebSocket.send(JSON.stringify({
        "buy": 1,
        "price": stake,
        "subscribe": 1,
        "parameters": {
            "amount": stake,
            "basis": "stake",
            "contract_type": contractType,
            "currency": currencyText.textContent || "USD",
            "duration": ticks,
            "duration_unit": "t",
            "underlying_symbol": marketDropdown.value
        },
        "passthrough": { "bulkRunId": token }
    }));
    return token;
}

// ---------------------------------------------------------------------
// COUNTER-TREND RUNS  (Only Ups / Only Downs, closed-candle + live-tick signal, flips after a loss)
// ---------------------------------------------------------------------
const btnToggleAutoFlip = pkEl('btn-toggle-auto-flip');
const btnBuyFlipUp = pkEl('btn-buy-flip-up');
const btnBuyFlipDown = pkEl('btn-buy-flip-down');
const btnQuoteFlip = pkEl('btn-quote-flip');
const btnResetFlip = pkEl('btn-reset-flip');
const FLIP_INPUT_IDS = ['flip-candle-tf', 'flip-stake', 'flip-ticks', 'flip-loss-ticks', 'flip-mult', 'flip-max-stake',
    'flip-cap-action', 'flip-tick-confirm', 'flip-min-body', 'flip-tp', 'flip-sl', 'flip-max-losses', 'flip-max-trades',
    'flip-on-loss', 'flip-stop-on-recovery', 'flip-bias'];
const FLIP_TF_LABEL = { 60: '1m', 120: '2m', 180: '3m', 300: '5m', 600: '10m', 900: '15m', 1800: '30m', 3600: '1h' };

let isAutoTradingFlip = false;
let flipRun = null;                 // live state of the current auto run
let flipRunId = 0;                  // bumps on every start so a late settlement from an old run is ignored
let flipOpen = false;               // an auto trade is in flight
let flipWatchdog = null;
let flipStopReason = '';
let flipErrorsInRow = 0;
let flipStats = { w: 0, l: 0, net: 0 };
const flipPendingTokens = new Map();   // token -> run id, until Deriv's receipt arrives
const flipActive = new Map();          // contract id -> { auto, token, runId }

let flipLastQuote = null, flipLastEpoch = 0, flipTickDir = 0, flipTickRun = 0;
let flipCandle = null, flipCandleKey = null, flipCandleFetching = false, flipCandleRetryAt = 0;

function flipReadConfig() {
    const cfg = {
        gran: parseInt((pkEl('flip-candle-tf') || {}).value, 10) || 300,
        bias: (pkEl('flip-bias') || {}).value === 'WITH' ? 'WITH' : 'OPPOSITE',   // OPPOSITE = fade the move
        stake: pkRound2(pkNum('flip-stake', 0.5)),
        ticks: pkClamp(Math.round(pkNum('flip-ticks', 2)), 2, 10),
        lossTicks: pkClamp(Math.round(pkNum('flip-loss-ticks', 3)), 2, 10),
        mult: Math.max(1, pkNum('flip-mult', 1)),
        maxStake: Math.max(0, pkNum('flip-max-stake', 0)),
        capAction: (pkEl('flip-cap-action') || {}).value || 'reset',
        tickConfirm: pkClamp(Math.round(pkNum('flip-tick-confirm', 1)), 1, 5),
        minBody: pkClamp(pkNum('flip-min-body', 0), 0, 100),
        tp: Math.max(0, pkNum('flip-tp', 0)),
        sl: Math.max(0, pkNum('flip-sl', 0)),
        maxLosses: Math.max(0, Math.round(pkNum('flip-max-losses', 0))),
        maxTrades: Math.max(0, Math.round(pkNum('flip-max-trades', 0))),
        flipOnLoss: !!(pkEl('flip-on-loss') && pkEl('flip-on-loss').checked),
        stopOnRecovery: !!(pkEl('flip-stop-on-recovery') && pkEl('flip-stop-on-recovery').checked)
    };
    if (!(cfg.stake >= 0.35)) cfg.error = 'Stake must be at least $0.35.';
    else if (cfg.maxStake > 0 && cfg.maxStake < cfg.stake) cfg.error = 'Max stake is lower than your base stake.';
    return cfg;
}

function flipPrice(v) {
    const d = getSymbolDecimals(marketDropdown.value);
    return Number(v).toFixed(d > 0 ? d : 2);
}
const flipDirName = (dir) => dir === 'UP' ? 'Only Ups' : 'Only Downs';

// --- tick + candle feed (runs on every tick, kept very light) ---
function flipOnTick(price, epoch) {
    if (Number.isFinite(price)) {
        if (flipLastQuote !== null) {
            const d = price > flipLastQuote ? 1 : price < flipLastQuote ? -1 : 0;
            if (d === 0) { flipTickDir = 0; flipTickRun = 0; }
            else if (d === flipTickDir) flipTickRun++;
            else { flipTickDir = d; flipTickRun = 1; }
        }
        flipLastQuote = price;
    }
    if (Number.isFinite(epoch) && epoch > 0) {
        flipLastEpoch = epoch;
        flipEnsureCandle();
    }
}

function flipCandleKeyNow(gran) {
    return `${marketDropdown.value}|${gran}|${Math.floor(flipLastEpoch / gran)}`;
}

// The "last closed candle" only changes at a timeframe boundary, so it is fetched once per boundary
// (and again after a market / timeframe change) instead of on every tick.
function flipEnsureCandle() {
    if (!(isAutoTradingFlip || activeTabId === 'tab-run-flip')) return;
    if (!pkWsOpen() || !marketDropdown.value || !flipLastEpoch) return;
    const gran = (isAutoTradingFlip && flipRun) ? flipRun.cfg.gran : (parseInt((pkEl('flip-candle-tf') || {}).value, 10) || 300);
    const key = flipCandleKeyNow(gran);
    if (flipCandleKey === key || flipCandleFetching || Date.now() < flipCandleRetryAt) return;
    flipCandleFetching = true;
    const nowEpoch = flipLastEpoch;
    hgProposal({ ticks_history: marketDropdown.value, end: 'latest', style: 'candles', granularity: gran, count: 4 }).then(r => {
        flipCandleFetching = false;
        const list = r && Array.isArray(r.candles) ? r.candles : null;
        if (!list) {
            flipCandleRetryAt = Date.now() + 5000;
            logToConsole(`[Counter-Trend Runs] Couldn't load the ${FLIP_TF_LABEL[gran] || gran + 's'} candle (${(r && r.error && r.error.message) || 'no data'}). Retrying shortly.`, "error-msg");
            return;
        }
        const closed = list.filter(c => Number(c.epoch) + gran <= nowEpoch);
        const c = closed[closed.length - 1];
        if (!c) { flipCandleRetryAt = Date.now() + 5000; return; }
        flipCandle = { epoch: Number(c.epoch), open: Number(c.open), high: Number(c.high), low: Number(c.low), close: Number(c.close) };
        flipCandleKey = key;
        flipRender();
    });
}

// The candle and the live ticks must AGREE on which way price is moving (the "move").
// Counter-trend (default) then buys the OPPOSITE run: a bullish candle + rising ticks buys Only Downs,
// a bearish candle + falling ticks buys Only Ups. "With the move" keeps the original behaviour.
function flipSignal(cfg) {
    const c = flipCandle;
    if (!c || !flipLastEpoch || flipCandleKey !== flipCandleKeyNow(cfg.gran)) {
        return { dir: null, wait: true, why: 'Syncing the last closed candle...' };
    }
    const candleDir = c.close > c.open ? 1 : c.close < c.open ? -1 : 0;
    const range = c.high - c.low;
    const bodyPct = range > 0 ? Math.abs(c.close - c.open) / range * 100 : 0;
    const base = { candleDir, bodyPct };
    if (candleDir === 0) return { ...base, dir: null, why: 'The last closed candle was flat' };
    if (cfg.minBody > 0 && bodyPct < cfg.minBody) return { ...base, dir: null, why: `Candle body ${bodyPct.toFixed(0)}% is under your ${cfg.minBody}% minimum` };
    const moveName = candleDir > 0 ? 'bullish' : 'bearish';
    const tickName = candleDir > 0 ? 'rising' : 'falling';
    if (flipTickDir === candleDir && flipTickRun >= cfg.tickConfirm) {
        const withDir = candleDir > 0 ? 'UP' : 'DOWN';
        const dir = cfg.bias === 'WITH' ? withDir : (withDir === 'UP' ? 'DOWN' : 'UP');
        const how = cfg.bias === 'WITH' ? 'trading with it' : `fading it (buying ${flipDirName(dir)})`;
        return { ...base, dir, why: `${FLIP_TF_LABEL[cfg.gran] || ''} candle ${moveName} + ${flipTickRun} ${tickName} tick${flipTickRun > 1 ? 's' : ''}, ${how}` };
    }
    return { ...base, dir: null, why: `Candle ${moveName}, waiting for ${cfg.tickConfirm} ${tickName} tick${cfg.tickConfirm > 1 ? 's' : ''}` };
}

// --- trading ---
function handleFlipTick() {
    if (!isAutoTradingFlip || flipOpen || !flipRun) return;
    const run = flipRun;
    let dir = run.force, why = 'flipped after a loss';
    if (!dir) {
        const s = flipSignal(run.cfg);
        if (!s.dir) return;
        dir = s.dir; why = s.why;
    }
    flipFire(dir, true, why);
}

function flipFire(dir, auto, why) {
    if (isTradingLocked()) { logToConsole(tradingLockMessage(), "error-msg"); return false; }
    if (!pkWsOpen()) { logToConsole("Error: Real-time stream must be connected before running trades.", "error-msg"); return false; }
    if (!marketDropdown.value) { logToConsole("[Counter-Trend Runs] Pick a market first.", "error-msg"); return false; }
    let stake, ticks;
    if (auto) {
        stake = flipRun.stake; ticks = flipRun.ticks;
    } else {
        const cfg = flipReadConfig();
        if (cfg.error) { logToConsole(`[Counter-Trend Runs] ${cfg.error}`, "error-msg"); return false; }
        stake = cfg.stake; ticks = cfg.ticks;
    }
    const token = pkBuy('RUNFLIP_', auto, dir === 'UP' ? 'RUNHIGH' : 'RUNLOW', stake, ticks);
    flipPendingTokens.set(token, auto ? flipRunId : null);
    if (auto) {
        flipOpen = true;
        flipRun.lastDir = dir;
        flipRun.force = null;
        clearTimeout(flipWatchdog);
        const runId = flipRunId;
        flipWatchdog = setTimeout(() => {
            if (flipOpen && runId === flipRunId) {
                flipOpen = false;
                logToConsole("[Counter-Trend Runs] The trade didn't report back in time - releasing it.", "error-msg");
                flipRender();
            }
        }, ticks * 3000 + 25000);
    }
    logToConsole(`[Counter-Trend Runs] ${auto ? 'Auto' : 'Manual'}: ${flipDirName(dir)}, $${stake.toFixed(2)}, ${ticks} ticks (${why}).`, "success-msg");
    flipRender();
    return true;
}

function flipOnReceipt(contractId, token) {
    const runId = flipPendingTokens.get(token);
    flipPendingTokens.delete(token);
    flipActive.set(contractId, { auto: token.startsWith('RUNFLIP_A_'), token, runId: runId === undefined ? null : runId });
    flipErrorsInRow = 0;
}

function flipHandleBuyError(incoming) {
    const token = incoming.echo_req.passthrough.bulkRunId;
    delete challengeBatchExpectedCounts[token];
    const runId = flipPendingTokens.get(token);
    flipPendingTokens.delete(token);
    if (token.startsWith('RUNFLIP_A_') && runId === flipRunId && isAutoTradingFlip) {
        flipOpen = false;
        flipErrorsInRow++;
        if (flipErrorsInRow >= 3) flipStop(`Deriv rejected ${flipErrorsInRow} buys in a row (${incoming.error.message})`);
    }
    flipRender();
}

function flipOnSettled(contract) {
    const info = flipActive.get(contract.contract_id);
    if (!info) return;
    flipActive.delete(contract.contract_id);
    const profit = parseFloat(contract.profit);
    const p = Number.isFinite(profit) ? profit : 0;
    const won = contract.status === 'won';
    flipStats.net += p;
    if (won) flipStats.w++; else flipStats.l++;

    const live = info.auto && info.runId === flipRunId && isAutoTradingFlip && flipRun;
    if (!live) { flipRender(); return; }

    clearTimeout(flipWatchdog);
    flipOpen = false;
    const run = flipRun, cfg = run.cfg;
    run.net += p;
    run.trades++;
    if (won) { run.wins++; run.lossStreak = 0; } else { run.losses++; run.lossStreak++; }

    // 1) run-level exits (same order as the original: take-profit first)
    if (cfg.tp > 0 && run.net >= cfg.tp) return flipStop(`take-profit hit (${pkMoney(run.net)})`);
    if (cfg.sl > 0 && run.net <= -cfg.sl) return flipStop(`stop-loss hit (${pkMoney(run.net)})`);

    if (won) {
        // original bot: a first-trade win or a net-positive win ends the session
        if (cfg.stopOnRecovery && (run.trades === 1 || run.net > 0)) return flipStop(`won and the run is in profit (${pkMoney(run.net)})`);
        run.stake = cfg.stake;                      // a win resets the stake
        run.recovery = run.net < 0;                 // still under water -> keep the longer run
        run.ticks = run.recovery ? cfg.lossTicks : cfg.ticks;
        run.force = null;                           // read the candle again
    } else {
        run.recovery = true;
        run.ticks = cfg.lossTicks;
        run.force = cfg.flipOnLoss ? (run.lastDir === 'UP' ? 'DOWN' : 'UP') : null;
        if (cfg.maxLosses > 0 && run.lossStreak >= cfg.maxLosses) return flipStop(`${run.lossStreak} losses in a row`);
        let next = pkRound2(cfg.stake * Math.pow(cfg.mult, run.lossStreak));
        if (cfg.maxStake > 0 && next > cfg.maxStake) {
            if (cfg.capAction === 'stop') return flipStop(`next stake $${next.toFixed(2)} would pass your $${cfg.maxStake.toFixed(2)} cap`);
            logToConsole(`[Counter-Trend Runs] Next stake $${next.toFixed(2)} would pass the $${cfg.maxStake.toFixed(2)} cap - back to the base stake.`, "system-msg");
            next = cfg.stake;
        }
        run.stake = next;
    }
    if (cfg.maxTrades > 0 && run.trades >= cfg.maxTrades) return flipStop(`max trades reached (${run.trades}/${cfg.maxTrades})`);
    logToConsole(`[Counter-Trend Runs] ${won ? 'Won' : 'Lost'} ${pkMoney(p)} | run ${pkMoney(run.net)} | next: ${run.force ? flipDirName(run.force) + ' (flip)' : 'wait for signal'}, $${run.stake.toFixed(2)}, ${run.ticks} ticks.`, won ? "success-msg" : "error-msg");
    flipRender();
}

function flipStop(reason) {
    flipStopReason = reason;
    logToConsole(`[Counter-Trend Runs] Auto-mode stopped - ${reason}.`, "system-msg");
    toggleAutoFlip(false);
}

function toggleAutoFlip(state) {
    if (!btnToggleAutoFlip) return;
    if (!state && !isAutoTradingFlip) return;
    if (state) {
        if (isAutoTradingFlip) return;
        if (isTradingLocked()) { logToConsole(tradingLockMessage(), "error-msg"); return; }
        if (!pkWsOpen()) { logToConsole("Error: Real-time stream must be connected before running trades.", "error-msg"); return; }
        if (!marketDropdown.value) { logToConsole("[Counter-Trend Runs] Pick a market first.", "error-msg"); return; }
        const cfg = flipReadConfig();
        if (cfg.error) { logToConsole(`[Counter-Trend Runs] ${cfg.error}`, "error-msg"); return; }
        pkEl('flip-ticks').value = cfg.ticks;
        pkEl('flip-loss-ticks').value = cfg.lossTicks;
        flipRunId++;
        flipRun = { cfg, net: 0, trades: 0, wins: 0, losses: 0, lossStreak: 0, stake: cfg.stake, ticks: cfg.ticks, recovery: false, force: null, lastDir: null };
        flipOpen = false;
        flipErrorsInRow = 0;
        flipStopReason = '';
        clearTimeout(flipWatchdog);
    }
    isAutoTradingFlip = state;
    btnToggleAutoFlip.textContent = state ? "Stop Counter-Trend Runs" : "Start Counter-Trend Runs";
    btnToggleAutoFlip.classList.toggle('stream-active', state);
    FLIP_INPUT_IDS.forEach(id => { const el = pkEl(id); if (el) el.disabled = state; });
    if (state) {
        flipEnsureCandle();             // the cache key (market + timeframe + time bucket) refetches only when needed
        const c = flipRun.cfg;
        logToConsole(`[Counter-Trend Runs] Started (${c.bias === 'WITH' ? 'with the move' : 'counter-trend: buying the opposite run'}): $${c.stake.toFixed(2)} stake, ${c.ticks} ticks (${c.lossTicks} in recovery), ${FLIP_TF_LABEL[c.gran] || c.gran + 's'} candles, TP ${c.tp > 0 ? '$' + c.tp.toFixed(2) : 'off'}, SL ${c.sl > 0 ? '$' + c.sl.toFixed(2) : 'off'}. Waiting for the candle and ticks to agree...`, "success-msg");
    } else {
        flipOpen = false;
        clearTimeout(flipWatchdog);
        logToConsole("[Counter-Trend Runs] Stopped." + (flipActive.size ? " Any trade already open will still settle." : ""));
    }
    flipRender();
}

async function flipCheckPayout() {
    if (!pkWsOpen()) { logToConsole("Error: Real-time stream must be connected before checking a payout.", "error-msg"); return; }
    const cfg = flipReadConfig();
    if (cfg.error) { logToConsole(`[Counter-Trend Runs] ${cfg.error}`, "error-msg"); return; }
    const symbol = marketDropdown.value;
    setButtonLoading(btnQuoteFlip, true, 'Checking...');
    try {
        const types = ['RUNHIGH', 'RUNLOW'];
        const res = await Promise.all(types.map(t => brfProposal(t, cfg.stake, cfg.ticks, symbol)));
        const bad = res.findIndex(r => !r || !r.proposal);
        if (bad !== -1) {
            const msg = (res[bad] && res[bad].error && res[bad].error.message) || 'no quote returned';
            pkSetText('flip-quote', `Deriv rejected the ${bad === 0 ? 'Only Ups' : 'Only Downs'} quote: ${msg}`, 'error-msg');
            return;
        }
        const q = res.map((r, i) => {
            const ask = parseFloat(r.proposal.ask_price) || cfg.stake, payout = parseFloat(r.proposal.payout) || 0;
            return { name: i === 0 ? 'Only Ups' : 'Only Downs', ask, payout, pct: ask > 0 ? (payout - ask) / ask * 100 : 0 };
        });
        const breakEven = q[0].payout > 0 ? q[0].ask / q[0].payout * 100 : 0;
        const fair = Math.pow(0.5, cfg.ticks) * 100;
        pkSetText('flip-quote', `${q.map(x => `${x.name} pays $${x.payout.toFixed(2)} (+${x.pct.toFixed(0)}%)`).join(' | ')}. Break-even needs ${breakEven.toFixed(1)}% wins; a clean ${cfg.ticks}-tick run is ~${fair.toFixed(1)}% likely on a random walk.`, 'system-msg');
        logToConsole(`[Counter-Trend Runs] Payout check (${cfg.ticks} ticks, $${cfg.stake.toFixed(2)}): ${q.map(x => `${x.name} $${x.payout.toFixed(2)}`).join(' | ')}.`, "system-msg");
    } finally {
        setButtonLoading(btnQuoteFlip, false);
    }
}

function flipRender() {
    if (!pkEl('flip-status')) return;
    const running = !!(isAutoTradingFlip && flipRun);
    const cfg = running ? flipRun.cfg : flipReadConfig();
    const run = flipRun;
    const open = pkWsOpen(), locked = isTradingLocked();
    pkSetHint('flip-hint', open, locked);
    const sig = flipSignal(cfg);
    const tf = FLIP_TF_LABEL[cfg.gran] || `${cfg.gran}s`;

    let status, cls = 'system-msg';
    if (!open) status = 'OFFLINE - connect the stream';
    else if (running && flipOpen) status = 'TRADE OPEN - waiting for it to settle';
    else if (running) { status = run.force ? `RUNNING - next trade is a forced flip to ${flipDirName(run.force)}` : 'RUNNING - waiting for the candle and ticks to agree'; cls = 'success-msg'; }
    else if (flipStopReason) { status = `STOPPED - ${flipStopReason}`; cls = 'error-msg'; }
    else { status = 'READY'; cls = 'success-msg'; }
    pkSetText('flip-status', status, cls);

    const rec = running && run.recovery;
    pkSetChip('flip-chip-mode', rec ? 'MODE: RECOVERY' : 'MODE: NORMAL', rec ? 'warn' : 'ok');
    if (running && run.force) pkSetChip('flip-chip-signal', `SIGNAL: FORCED ${run.force === 'UP' ? 'UPS' : 'DOWNS'}`, 'warn');
    else if (sig.dir) pkSetChip('flip-chip-signal', `SIGNAL: ${sig.dir === 'UP' ? 'ONLY UPS' : 'ONLY DOWNS'}${cfg.bias === 'WITH' ? '' : ' (FADE)'}`, 'ok');
    else if (sig.wait) pkSetChip('flip-chip-signal', 'SIGNAL: SYNCING', 'warn');
    else pkSetChip('flip-chip-signal', 'SIGNAL: NONE', '');
    if (!open) pkSetChip('flip-chip-entry', 'ENTRY: STREAM OFFLINE', 'bad');
    else if (locked) pkSetChip('flip-chip-entry', 'ENTRY: LOCKED (SESSION)', 'bad');
    else if (running && flipOpen) pkSetChip('flip-chip-entry', 'ENTRY: TRADE OPEN', 'warn');
    else if (running) pkSetChip('flip-chip-entry', (run.force || sig.dir) ? 'ENTRY: READY ON NEXT TICK' : 'ENTRY: WAITING FOR SIGNAL', (run.force || sig.dir) ? 'ok' : 'warn');
    else pkSetChip('flip-chip-entry', 'ENTRY: READY', 'ok');

    if (flipCandle && flipCandleKey === flipCandleKeyNow(cfg.gran)) {
        const c = flipCandle;
        const arrow = c.close > c.open ? '\u25B2 bullish' : c.close < c.open ? '\u25BC bearish' : '\u2194 flat';
        pkSetText('flip-candle', `${tf} candle ${arrow} | open ${flipPrice(c.open)} close ${flipPrice(c.close)} | body ${sig.bodyPct !== undefined ? sig.bodyPct.toFixed(0) : '--'}%`,
            c.close > c.open ? 'success-msg' : c.close < c.open ? 'error-msg' : 'system-msg');
    } else {
        pkSetText('flip-candle', open ? `Loading the last closed ${tf} candle...` : '--', 'system-msg');
    }
    if (flipLastQuote === null) pkSetText('flip-tick', '--', 'system-msg');
    else if (flipTickDir === 0) pkSetText('flip-tick', 'Last tick unchanged - no direction yet', 'system-msg');
    else pkSetText('flip-tick', `${flipTickDir > 0 ? '\u25B2 rising' : '\u25BC falling'} x${flipTickRun} (needs ${cfg.tickConfirm})`, flipTickDir > 0 ? 'success-msg' : 'error-msg');

    const stakeNow = running ? run.stake : cfg.stake, ticksNow = running ? run.ticks : cfg.ticks;
    pkSetText('flip-next', `${running && run.force ? flipDirName(run.force) + ' (flip)' : 'signal-driven'} | $${stakeNow.toFixed(2)} | ${ticksNow} ticks`, 'system-msg');
    pkSetText('flip-wl', `${flipStats.w} / ${flipStats.l}${run ? ` (this run: ${run.wins} / ${run.losses}, loss streak ${run.lossStreak})` : ''}`, 'system-msg');
    const net = run ? run.net : 0;
    pkSetText('flip-net', `${run ? 'This run ' + pkMoney(net) + ' | ' : ''}All time ${pkMoney(flipStats.net)}`, flipStats.net > 0 ? 'success-msg' : flipStats.net < 0 ? 'error-msg' : 'system-msg');
}

// ---------------------------------------------------------------------
// EVEN/ODD MARTINGALE  (Digit Even / Odd with a recovery ladder and hard limits)
// ---------------------------------------------------------------------
const btnToggleAutoBeast = pkEl('btn-toggle-auto-beast');
const btnBuyBeast = pkEl('btn-buy-beast');
const btnQuoteBeast = pkEl('btn-quote-beast');
const btnResetBeast = pkEl('btn-reset-beast');
const BEAST_INPUT_IDS = ['beast-side', 'beast-stake', 'beast-ticks', 'beast-mode', 'beast-mult', 'beast-cap-on', 'beast-max-stake',
    'beast-cap-action', 'beast-tp', 'beast-sl', 'beast-max-losses', 'beast-max-trades', 'beast-wait-digits', 'beast-gap',
    'beast-sp-on', 'beast-sp-auto', 'beast-sp-sample', 'beast-sp-minlen', 'beast-sp-edge', 'beast-sp-obs'];

let isAutoTradingBeast = false;
let beastRun = null;
let beastRunId = 0;
let beastOpen = false;
let beastWatchdog = null;
let beastStopReason = '';
let beastErrorsInRow = 0;
let beastGapRemaining = 0;
let beastRatio = 0.95;              // profit per $1 staked on a win; replaced by Deriv's real quote / the last win
let beastDigits = [];
let beastStats = { w: 0, l: 0, net: 0 };
const beastPendingTokens = new Map();
const beastActive = new Map();

function beastReadConfig() {
    const cfg = {
        side: (pkEl('beast-side') || {}).value === 'ODD' ? 'ODD' : 'EVEN',
        stake: pkRound2(pkNum('beast-stake', 1)),
        ticks: pkClamp(Math.round(pkNum('beast-ticks', 1)), 1, 10),
        mode: (pkEl('beast-mode') || {}).value === 'SMART' ? 'SMART' : 'MULT',
        mult: Math.max(1, pkNum('beast-mult', 1.5)),
        capOn: !!(pkEl('beast-cap-on') && pkEl('beast-cap-on').checked),
        maxStake: Math.max(0, pkNum('beast-max-stake', 0)),
        capAction: (pkEl('beast-cap-action') || {}).value || 'reset',
        tp: Math.max(0, pkNum('beast-tp', 0)),
        sl: Math.max(0, pkNum('beast-sl', 0)),
        maxLosses: Math.max(0, Math.round(pkNum('beast-max-losses', 0))),
        maxTrades: Math.max(0, Math.round(pkNum('beast-max-trades', 0))),
        waitDigits: pkClamp(Math.round(pkNum('beast-wait-digits', 0)), 0, 10),
        gap: pkClamp(Math.round(pkNum('beast-gap', 0)), 0, 60),
        spOn: !!(pkEl('beast-sp-on') && pkEl('beast-sp-on').checked),
        spAuto: !(pkEl('beast-sp-auto') && !pkEl('beast-sp-auto').checked),
        spSample: pkClamp(Math.round(pkNum('beast-sp-sample', 300)), 60, 2000),
        spMinLen: pkClamp(Math.round(pkNum('beast-sp-minlen', 2)), 1, 8),
        spEdge: pkClamp(pkNum('beast-sp-edge', 8), 0, 30),
        spObs: pkClamp(Math.round(pkNum('beast-sp-obs', 12)), 3, 200)
    };
    cfg.type = cfg.side === 'EVEN' ? 'DIGITEVEN' : 'DIGITODD';
    if (!(cfg.stake >= 0.35)) cfg.error = 'Base stake must be at least $0.35.';
    else if (cfg.capOn && !(cfg.maxStake >= cfg.stake)) cfg.error = 'Max stake must be at least your base stake.';
    return cfg;
}

function beastOnTick(digit) {
    beastDigits.push(digit);
    if (beastDigits.length > 12) beastDigits.shift();
}

// Optional entry filter: for Even wait for N Odd digits in a row first (and the reverse for Odd).
function beastTriggerMet(cfg) {
    if (cfg.waitDigits <= 0) return true;
    if (beastDigits.length < cfg.waitDigits) return false;
    const want = cfg.side === 'EVEN' ? 1 : 0;
    return beastDigits.slice(-cfg.waitDigits).every(d => d % 2 === want);
}

var beastSpikePlan = null;       // side chosen by the spike analysis for the trade about to go out
var beastSpikeLast = null;
var beastSpikeWaits = 0;

// Spike Reversal: a run of Even digits (or Odd) that has hit this market's usual length -> buy the OPPOSITE side.
function beastSmartCheck() {
    const key = 'b|' + marketDropdown.value + '|' + digitStatSeq + '|' + digitStatDigits.length;
    if (smCache.key === key) return smCache.out;
    const bits = digitStatDigits.map(d => (d % 2 === 0 ? 1 : 0));         // 1 = even
    const a = smDecide(bits, 0.5, true);
    if (a.ready && a.cur) { a.spikeName = a.cur.v === 1 ? 'Even' : 'Odd'; a.L = a.cur.L; }
    if (a.go) {
        a.side = a.bet === 1 ? 'EVEN' : 'ODD';
        const sideName = a.side === 'EVEN' ? 'Even' : 'Odd';
        a.mode = a.bet === a.cur.v ? 'continuation' : 'reversal';
        const chosenK = a.bet === 1 ? a.est.k : a.est.n - a.est.k;      // how often the market went the side we are buying
        a.verdictText = `GO - buy ${sideName} (${a.mode}) after ${a.L} ${a.spikeName} in a row: market went ${sideName} ${chosenK}/${a.est.n} times from here; rule proven ${a.bt.hits}/${a.bt.bets} on the last ${Math.min(SM_BACKTEST, a.n)} ticks`;
        a.summary = `${a.mode} - ${a.L} ${a.spikeName} in a row, market went ${sideName} ${chosenK}/${a.est.n} from this state, rule ${a.bt.hits}/${a.bt.bets} (z ${a.bt.z.toFixed(1)}) on the last ${Math.min(SM_BACKTEST, a.n)} ticks`;
    }
    smCache = { key, out: a };
    return a;
}

function beastSpikeCheck(cfg) {
    if (cfg.spAuto) { const a = beastSmartCheck(); beastSpikeLast = a; return a; }
    const bits = digitStatDigits.slice(-cfg.spSample).map(d => d % 2);   // 0 = even, 1 = odd
    const a = srAnalyze(bits, 0.5, { minLen: cfg.spMinLen, edge: cfg.spEdge, minObs: cfg.spObs });
    a.spikeName = a.v === 0 ? 'Even' : 'Odd';
    a.side = a.v === 0 ? 'ODD' : 'EVEN';
    beastSpikeLast = a;
    return a;
}

function handleBeastTick() {
    if (!isAutoTradingBeast || beastOpen || !beastRun) return;
    if (beastGapRemaining > 0) { beastGapRemaining--; return; }
    const cfg = beastRun.cfg;
    if (cfg.spOn) {
        const a = beastSpikeCheck(cfg);
        if (!a.go) {
            beastSpikeWaits++;
            if (beastSpikeWaits === 1 || beastSpikeWaits % 25 === 0) logToConsole(`[Even/Odd Martingale] ${cfg.spAuto ? 'Smart analysis' : 'Spike analysis'}: ${a.verdictText && cfg.spAuto ? a.verdictText : srVerdictText(a, a.spikeName || '')}. Checking every tick.`, "system-msg");
            return;
        }
        beastSpikePlan = { side: a.side, type: a.side === 'EVEN' ? 'DIGITEVEN' : 'DIGITODD', a };
        beastSpikeWaits = 0;
    } else if (!beastTriggerMet(cfg)) return;
    beastFire(true);
}

function beastFire(auto) {
    if (isTradingLocked()) { logToConsole(tradingLockMessage(), "error-msg"); return false; }
    if (!pkWsOpen()) { logToConsole("Error: Real-time stream must be connected before running trades.", "error-msg"); return false; }
    if (!marketDropdown.value) { logToConsole("[Even/Odd Martingale] Pick a market first.", "error-msg"); return false; }
    let cfg, stake;
    if (auto) { cfg = beastRun.cfg; stake = beastRun.stake; }
    else {
        cfg = beastReadConfig();
        if (cfg.error) { logToConsole(`[Even/Odd Martingale] ${cfg.error}`, "error-msg"); return false; }
        stake = cfg.stake;
    }
    const planned = auto && cfg.spOn && beastSpikePlan ? beastSpikePlan : null;
    const tradeType = planned ? planned.type : cfg.type;
    const tradeSide = planned ? planned.side : cfg.side;
    const token = pkBuy('PBEAST_', auto, tradeType, stake, cfg.ticks);
    beastPendingTokens.set(token, auto ? beastRunId : null);
    if (planned) {
        const a = planned.a;
        if (a.summary) logToConsole(`[Even/Odd Martingale] Smart decision: ${a.summary} -> buying ${tradeSide === 'EVEN' ? 'Even' : 'Odd'}.`, "success-msg");
        else logToConsole(`[Even/Odd Martingale] Spike reversal: ${a.L} ${a.spikeName} in a row (usual ${a.typical}), market reversal rate ${(a.hazard * 100).toFixed(0)}% from ${a.reached} similar spikes -> buying ${tradeSide === 'EVEN' ? 'Even' : 'Odd'}.`, "success-msg");
        beastSpikePlan = null;
    }
    if (auto) {
        beastOpen = true;
        beastDigits = [];               // a fresh trigger is needed for the next entry
        clearTimeout(beastWatchdog);
        const runId = beastRunId;
        beastWatchdog = setTimeout(() => {
            if (beastOpen && runId === beastRunId) {
                beastOpen = false;
                logToConsole("[Even/Odd Martingale] The trade didn't report back in time - releasing it.", "error-msg");
                beastRender();
            }
        }, cfg.ticks * 3000 + 25000);
    }
    logToConsole(`[Even/Odd Martingale] ${auto ? 'Auto' : 'Manual'}: Digit ${tradeSide === 'EVEN' ? 'Even' : 'Odd'}, $${stake.toFixed(2)}, ${cfg.ticks} tick${cfg.ticks > 1 ? 's' : ''}${auto && beastRun.lossStreak ? ` (loss streak ${beastRun.lossStreak})` : ''}.`, "success-msg");
    beastRender();
    return true;
}

function beastOnReceipt(contractId, token) {
    const runId = beastPendingTokens.get(token);
    beastPendingTokens.delete(token);
    beastActive.set(contractId, { auto: token.startsWith('PBEAST_A_'), token, runId: runId === undefined ? null : runId });
    beastErrorsInRow = 0;
}

function beastHandleBuyError(incoming) {
    const token = incoming.echo_req.passthrough.bulkRunId;
    delete challengeBatchExpectedCounts[token];
    const runId = beastPendingTokens.get(token);
    beastPendingTokens.delete(token);
    if (token.startsWith('PBEAST_A_') && runId === beastRunId && isAutoTradingBeast) {
        beastOpen = false;
        beastErrorsInRow++;
        if (beastErrorsInRow >= 3) beastStop(`Deriv rejected ${beastErrorsInRow} buys in a row (${incoming.error.message})`);
    }
    beastRender();
}

// Smart recovery: the next win must repay every loss in the streak AND earn one base-stake profit.
function beastNextStake(run, cfg) {
    if (cfg.mode === 'SMART') return pkCeil2(run.lossTotal / beastRatio + cfg.stake);
    return pkRound2(cfg.stake * Math.pow(cfg.mult, run.lossStreak));
}

function beastOnSettled(contract) {
    const info = beastActive.get(contract.contract_id);
    if (!info) return;
    beastActive.delete(contract.contract_id);
    const profit = parseFloat(contract.profit);
    const p = Number.isFinite(profit) ? profit : 0;
    const won = contract.status === 'won';
    const buy = parseFloat(contract.buy_price);
    beastStats.net += p;
    if (won) beastStats.w++; else beastStats.l++;
    if (won && p > 0 && buy > 0) beastRatio = pkClamp(p / buy, 0.05, 20);

    const live = info.auto && info.runId === beastRunId && isAutoTradingBeast && beastRun;
    if (!live) { beastRender(); return; }

    clearTimeout(beastWatchdog);
    beastOpen = false;
    const run = beastRun, cfg = run.cfg;
    run.net += p;
    run.trades++;
    beastGapRemaining = cfg.gap;
    if (won) {
        run.wins++; run.lossStreak = 0; run.lossTotal = 0; run.stake = cfg.stake;
    } else {
        run.losses++; run.lossStreak++; run.lossTotal += Math.abs(p) || (buy > 0 ? buy : run.stake);
    }

    if (cfg.tp > 0 && run.net >= cfg.tp) return beastStop(`take-profit hit (${pkMoney(run.net)})`);
    if (cfg.sl > 0 && run.net <= -cfg.sl) return beastStop(`stop-loss hit (${pkMoney(run.net)})`);
    if (!won) {
        if (cfg.maxLosses > 0 && run.lossStreak >= cfg.maxLosses) return beastStop(`${run.lossStreak} losses in a row`);
        let next = beastNextStake(run, cfg);
        if (cfg.capOn && cfg.maxStake > 0 && next > cfg.maxStake) {
            if (cfg.capAction === 'stop') return beastStop(`next stake $${next.toFixed(2)} would pass your $${cfg.maxStake.toFixed(2)} cap`);
            logToConsole(`[Even/Odd Martingale] Next stake $${next.toFixed(2)} would pass the $${cfg.maxStake.toFixed(2)} cap - back to the base stake.`, "system-msg");
            next = cfg.stake;
            run.lossTotal = 0;          // the recovery ladder starts over
        }
        run.stake = next;
    }
    if (cfg.maxTrades > 0 && run.trades >= cfg.maxTrades) return beastStop(`max trades reached (${run.trades}/${cfg.maxTrades})`);
    logToConsole(`[Even/Odd Martingale] ${won ? 'Won' : 'Lost'} ${pkMoney(p)} | run ${pkMoney(run.net)} | next stake $${run.stake.toFixed(2)}.`, won ? "success-msg" : "error-msg");
    beastRender();
}

function beastStop(reason) {
    beastStopReason = reason;
    logToConsole(`[Even/Odd Martingale] Auto-mode stopped - ${reason}.`, "system-msg");
    toggleAutoBeast(false);
}

function toggleAutoBeast(state) {
    if (!btnToggleAutoBeast) return;
    if (!state && !isAutoTradingBeast) return;
    if (state) {
        if (isAutoTradingBeast) return;
        if (isTradingLocked()) { logToConsole(tradingLockMessage(), "error-msg"); return; }
        if (!pkWsOpen()) { logToConsole("Error: Real-time stream must be connected before running trades.", "error-msg"); return; }
        if (!marketDropdown.value) { logToConsole("[Even/Odd Martingale] Pick a market first.", "error-msg"); return; }
        const cfg = beastReadConfig();
        if (cfg.error) { logToConsole(`[Even/Odd Martingale] ${cfg.error}`, "error-msg"); return; }
        pkEl('beast-ticks').value = cfg.ticks;
        beastRunId++;
        beastSpikePlan = null; beastSpikeLast = null; beastSpikeWaits = 0;
        beastRun = { cfg, net: 0, trades: 0, wins: 0, losses: 0, lossStreak: 0, lossTotal: 0, stake: cfg.stake };
        beastOpen = false;
        beastErrorsInRow = 0;
        beastGapRemaining = 0;
        beastStopReason = '';
        beastDigits = [];
        clearTimeout(beastWatchdog);
        if (cfg.mode === 'SMART') beastLearnRatio(cfg);
    }
    isAutoTradingBeast = state;
    btnToggleAutoBeast.textContent = state ? "Stop Even/Odd Martingale" : "Start Even/Odd Martingale";
    btnToggleAutoBeast.classList.toggle('stream-active', state);
    BEAST_INPUT_IDS.forEach(id => { const el = pkEl(id); if (el) el.disabled = state; });
    if (state) {
        const c = beastRun.cfg;
        logToConsole(`[Even/Odd Martingale] Started: Digit ${c.side === 'EVEN' ? 'Even' : 'Odd'}, $${c.stake.toFixed(2)} base stake, ${c.ticks} tick${c.ticks > 1 ? 's' : ''}, ${c.mode === 'SMART' ? 'smart recovery' : c.mult + 'x multiplier'}, cap ${c.capOn ? '$' + c.maxStake.toFixed(2) : 'off'}, TP ${c.tp > 0 ? '$' + c.tp.toFixed(2) : 'off'}, SL ${c.sl > 0 ? '$' + c.sl.toFixed(2) : 'off'}.`, "success-msg");
    } else {
        beastOpen = false;
        clearTimeout(beastWatchdog);
        logToConsole("[Even/Odd Martingale] Stopped." + (beastActive.size ? " Any trade already open will still settle." : ""));
    }
    beastRender();
}

// Reads Deriv's real payout ratio so Smart recovery sizes the first recovery stake correctly.
async function beastLearnRatio(cfg) {
    try {
        const r = await brfProposal(cfg.type, cfg.stake, cfg.ticks, marketDropdown.value);
        if (r && r.proposal) {
            const ask = parseFloat(r.proposal.ask_price), pay = parseFloat(r.proposal.payout);
            if (ask > 0 && pay > ask) beastRatio = pkClamp((pay - ask) / ask, 0.05, 20);
        }
    } catch (e) { /* keep the previous ratio */ }
}

async function beastCheckPayout() {
    if (!pkWsOpen()) { logToConsole("Error: Real-time stream must be connected before checking a payout.", "error-msg"); return; }
    const cfg = beastReadConfig();
    if (cfg.error) { logToConsole(`[Even/Odd Martingale] ${cfg.error}`, "error-msg"); return; }
    setButtonLoading(btnQuoteBeast, true, 'Checking...');
    try {
        const r = await brfProposal(cfg.type, cfg.stake, cfg.ticks, marketDropdown.value);
        if (!r || !r.proposal) {
            pkSetText('beast-quote', `Deriv rejected the quote: ${(r && r.error && r.error.message) || 'no quote returned'}`, 'error-msg');
            return;
        }
        const ask = parseFloat(r.proposal.ask_price) || cfg.stake, pay = parseFloat(r.proposal.payout) || 0;
        const ratio = ask > 0 ? (pay - ask) / ask : 0;
        if (ratio > 0) beastRatio = pkClamp(ratio, 0.05, 20);
        const be = pay > 0 ? ask / pay * 100 : 0;
        // After n losses a flat-multiplier ladder only repays everything if the multiplier is at least 1 + 1/ratio
        const need = ratio > 0 ? 1 + 1 / ratio : 0;
        pkSetText('beast-quote', `Digit ${cfg.side === 'EVEN' ? 'Even' : 'Odd'} pays $${pay.toFixed(2)} on $${ask.toFixed(2)} (+${(ratio * 100).toFixed(1)}%). Break-even needs ${be.toFixed(1)}% wins vs 50% chance. A multiplier below ${need.toFixed(2)}x can't fully repay a losing streak; Smart recovery sizes it exactly.`, 'system-msg');
        logToConsole(`[Even/Odd Martingale] Payout check: $${pay.toFixed(2)} on $${ask.toFixed(2)} stake (+${(ratio * 100).toFixed(1)}%).`, "system-msg");
    } finally {
        setButtonLoading(btnQuoteBeast, false);
    }
}

function beastRender() {
    if (!pkEl('beast-status')) return;
    const running = !!(isAutoTradingBeast && beastRun);
    const cfg = running ? beastRun.cfg : beastReadConfig();
    const run = beastRun;
    const open = pkWsOpen(), locked = isTradingLocked();
    pkSetHint('beast-hint', open, locked);

    let status, cls = 'system-msg';
    if (!open) status = 'OFFLINE - connect the stream';
    else if (running && beastOpen) status = 'TRADE OPEN - waiting for it to settle';
    else if (running && beastGapRemaining > 0) { status = `RUNNING - skipping ${beastGapRemaining} tick${beastGapRemaining > 1 ? 's' : ''} before the next trade`; cls = 'success-msg'; }
    else if (running && cfg.spOn) { status = 'RUNNING - hunting a spike reversal'; cls = 'success-msg'; }
    else if (running) { status = cfg.waitDigits > 0 ? `RUNNING - waiting for ${cfg.waitDigits} ${cfg.side === 'EVEN' ? 'odd' : 'even'} digit${cfg.waitDigits > 1 ? 's' : ''} in a row` : 'RUNNING - buying on the next tick'; cls = 'success-msg'; }
    else if (beastStopReason) { status = `STOPPED - ${beastStopReason}`; cls = 'error-msg'; }
    else { status = 'READY'; cls = 'success-msg'; }
    pkSetText('beast-status', status, cls);

    pkSetChip('beast-chip-mode', cfg.mode === 'SMART' ? 'RECOVERY: SMART (LIVE PAYOUT)' : `RECOVERY: ${cfg.mult}x MULTIPLIER`, 'ok');
    const stakeNow = running ? run.stake : cfg.stake;
    pkSetChip('beast-chip-stake', `STAKE: $${stakeNow.toFixed(2)}${cfg.capOn ? ` / CAP $${cfg.maxStake.toFixed(2)}` : ' / NO CAP'}`, running && run.lossStreak ? 'warn' : 'ok');
    if (!open) pkSetChip('beast-chip-entry', 'ENTRY: STREAM OFFLINE', 'bad');
    else if (locked) pkSetChip('beast-chip-entry', 'ENTRY: LOCKED (SESSION)', 'bad');
    else if (running && beastOpen) pkSetChip('beast-chip-entry', 'ENTRY: TRADE OPEN', 'warn');
    else if (running) { const hold = beastGapRemaining > 0 || (cfg.spOn ? !(beastSpikeLast && beastSpikeLast.go) : !beastTriggerMet(cfg)); pkSetChip('beast-chip-entry', hold ? 'ENTRY: WAITING' : 'ENTRY: READY ON NEXT TICK', hold ? 'warn' : 'ok'); }
    else pkSetChip('beast-chip-entry', 'ENTRY: READY', 'ok');

    {   // Even / Odd percentages over the last N ticks (shares the Digit Stats history)
        const want = pkClamp(Math.round(pkNum('beast-stat-window', 100)), 1, 5000);
        const src = digitStatDigits.slice(-want);
        const tot = src.length;
        let ev = 0;
        for (let i = 0; i < tot; i++) if (src[i] % 2 === 0) ev++;
        const od = tot - ev;
        const evEl = pkEl('beast-eo-even'), odEl = pkEl('beast-eo-odd');
        if (!tot) {
            pkSetText('beast-eo-pct', 'Waiting for ticks...', 'system-msg');
            if (evEl) evEl.style.width = '50%';
            if (odEl) odEl.style.width = '50%';
        } else {
            const pe = ev / tot * 100, po = od / tot * 100;
            const lead = ev === od ? 'even' : (ev > od ? 'Even leads' : 'Odd leads');
            pkSetText('beast-eo-pct', `Even ${pe.toFixed(1)}% (${ev}) | Odd ${po.toFixed(1)}% (${od}) over ${tot}${tot < want ? ' of ' + want : ''} ticks${ev === od ? ' | level' : ' | ' + lead}`,
                ev === od ? 'system-msg' : (ev > od ? 'success-msg' : 'error-msg'));
            if (evEl) evEl.style.width = pe + '%';
            if (odEl) odEl.style.width = po + '%';
        }
    }
    {   // Spike reversal panel
        ['beast-sp-sample', 'beast-sp-minlen', 'beast-sp-edge', 'beast-sp-obs'].forEach(id => { const el = pkEl(id); if (el) el.disabled = running || (cfg.spOn && cfg.spAuto); });
        const vEl = pkEl('beast-sp-verdict');
        if (vEl) {
            if (!cfg.spOn) {
                pkSetText('beast-sp-verdict', 'Spike Reversal OFF', 'system-msg');
                pkSetText('beast-sp-detail', '', 'system-msg');
                const st = pkEl('beast-sp-strip'); if (st) st.innerHTML = '';
            } else {
                const a = (running && beastSpikeLast) ? beastSpikeLast : beastSpikeCheck(cfg);
                pkSetText('beast-sp-verdict', cfg.spAuto && a.verdictText ? a.verdictText : srVerdictText(a, a.spikeName || ''), a.go ? 'success-msg' : 'system-msg');
                pkSetText('beast-sp-detail', a.ready && !a.notSpike ? a.reasons.join(' | ') : '', 'system-msg');
                const st = pkEl('beast-sp-strip');
                if (st) {
                    const tail = digitStatDigits.slice(-30);
                    const L = a.ready ? (a.L || 0) : 0;
                    st.innerHTML = tail.map((d, i) => {
                        const even = d % 2 === 0, inSpike = i >= tail.length - L;
                        return `<span style="display:inline-block;width:19px;text-align:center;border-radius:4px;font-size:.72rem;font-weight:700;padding:1px 0;margin:1px;background:${even ? 'rgba(96,165,250,.22)' : 'rgba(251,191,36,.25)'};color:${even ? '#60a5fa' : '#fbbf24'};${inSpike ? 'outline:1.5px solid currentColor;' : ''}">${even ? 'E' : 'O'}</span>`;
                    }).join('');
                }
            }
        }
    }
    const digitsEl = pkEl('beast-digits');
    if (digitsEl) digitsEl.textContent = beastDigits.length ? beastDigits.slice(-12).map(d => `${d}${d % 2 === 0 ? 'e' : 'o'}`).join(' ') : '--';
    pkSetText('beast-streak', running ? `${run.lossStreak} loss${run.lossStreak === 1 ? '' : 'es'} in a row (${pkMoney(-run.lossTotal)} to recover)` : '0', 'system-msg');
    pkSetText('beast-next', `Digit ${cfg.side === 'EVEN' ? 'Even' : 'Odd'} | $${stakeNow.toFixed(2)} | ${cfg.ticks} tick${cfg.ticks > 1 ? 's' : ''}`, 'system-msg');
    pkSetText('beast-wl', `${beastStats.w} / ${beastStats.l}${run ? ` (this run: ${run.wins} / ${run.losses})` : ''}`, 'system-msg');
    pkSetText('beast-net', `${run ? 'This run ' + pkMoney(run.net) + ' | ' : ''}All time ${pkMoney(beastStats.net)}`, beastStats.net > 0 ? 'success-msg' : beastStats.net < 0 ? 'error-msg' : 'system-msg');
}

// ---------------------------------------------------------------------
// Shared hooks + wiring
// ---------------------------------------------------------------------
function pkOnTick(price, epoch, digit) {
    flipOnTick(price, epoch);
    beastOnTick(digit);
    mrOnTick(digit);
    if (typeof ouSmartOnTick === 'function') ouSmartOnTick(digit);
    if (typeof ouAutoOnTick === 'function') ouAutoOnTick();
}
function pkOnSymbolChange() {
    flipLastQuote = null; flipTickDir = 0; flipTickRun = 0;
    flipCandle = null; flipCandleKey = null; flipCandleRetryAt = 0;
    beastDigits = [];
}
function pkRenderOnTick() {
    if (isAutoTradingFlip || activeTabId === 'tab-run-flip') flipRender();
    if (isAutoTradingBeast || activeTabId === 'tab-parity-beast') beastRender();
    if (isAutoTradingMagic || activeTabId === 'tab-magic') mrRender();
}

if (btnToggleAutoFlip) btnToggleAutoFlip.addEventListener('click', pkSafe('Counter-Trend Runs', () => toggleAutoFlip(!isAutoTradingFlip)));
if (btnBuyFlipUp) btnBuyFlipUp.addEventListener('click', pkSafe('Counter-Trend Runs', () => flipFire('UP', false, 'manual buy')));
if (btnBuyFlipDown) btnBuyFlipDown.addEventListener('click', pkSafe('Counter-Trend Runs', () => flipFire('DOWN', false, 'manual buy')));
if (btnQuoteFlip) btnQuoteFlip.addEventListener('click', pkSafe('Counter-Trend Runs', () => flipCheckPayout()));
if (btnResetFlip) btnResetFlip.addEventListener('click', () => {
    flipStats = { w: 0, l: 0, net: 0 };
    flipStopReason = '';
    if (!isAutoTradingFlip) flipRun = null;
    pkSetText('flip-quote', 'Not checked yet', 'system-msg');
    logToConsole("[Counter-Trend Runs] Stats reset.");
    flipRender();
});
if (btnToggleAutoBeast) btnToggleAutoBeast.addEventListener('click', pkSafe('Even/Odd Martingale', () => toggleAutoBeast(!isAutoTradingBeast)));
if (btnBuyBeast) btnBuyBeast.addEventListener('click', pkSafe('Even/Odd Martingale', () => beastFire(false)));
if (btnQuoteBeast) btnQuoteBeast.addEventListener('click', pkSafe('Even/Odd Martingale', () => beastCheckPayout()));
if (btnResetBeast) btnResetBeast.addEventListener('click', () => {
    beastStats = { w: 0, l: 0, net: 0 };
    beastStopReason = '';
    if (!isAutoTradingBeast) beastRun = null;
    pkSetText('beast-quote', 'Not checked yet', 'system-msg');
    logToConsole("[Even/Odd Martingale] Stats reset.");
    beastRender();
});
FLIP_INPUT_IDS.forEach(id => { const el = pkEl(id); if (el) el.addEventListener('change', () => { if (id === 'flip-candle-tf') flipEnsureCandle(); flipRender(); }); });
BEAST_INPUT_IDS.forEach(id => { const el = pkEl(id); if (el) el.addEventListener('change', beastRender); });
{ const w = pkEl('beast-stat-window'); if (w) { w.addEventListener('input', beastRender); w.addEventListener('change', beastRender); } }
// Refresh the panel (and the lock hint) the instant its tab is opened.
document.querySelectorAll('.tab-btn[data-target="tab-run-flip"]').forEach(b => b.addEventListener('click', () => flipRender()));
document.querySelectorAll('.tab-btn[data-target="tab-parity-beast"]').forEach(b => b.addEventListener('click', () => beastRender()));
flipRender();
beastRender();
// Keep the panels fresh (stream state, session lock) while one of these tabs is open.
setInterval(() => { if (activeTabId === 'tab-run-flip') flipRender(); if (activeTabId === 'tab-parity-beast') beastRender(); }, 1000);

// =====================================================================================================
// MAGIC RECOVERY - one-to-one port of the Deriv Bot Builder strategy of the same name.
//   Digits Over/Under, 1 tick. Each trade: Random = integer 0-9; the Loss counter picks the prediction
//   digit (trade options ladder) and Over/Under (purchase conditions ladder).
//   Win:  Stake = Win Stake, Loss = 0.      Loss: Loss += 1; if Loss >= 1, Stake = |profit| x 2.2.
//   After a LOSS it stops when total loss >= Stop Loss; after a WIN it stops when total profit >=
//   Expected Profit; otherwise it trades again while runsCounter < runs.
// =====================================================================================================
const MR_OPS = {
    '=': (a, b) => a === b, '!=': (a, b) => a !== b, '<': (a, b) => a < b,
    '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b
};
const MR_OP_LABEL = { '=': '=', '!=': '\u2260', '<': '<', '<=': '\u2264', '>': '>', '>=': '\u2265' };
const MR_INPUT_IDS = ['mr-stake', 'mr-win-stake', 'mr-ticks', 'mr-expected', 'mr-stoploss', 'mr-runs', 'mr-rec-op', 'mr-rec-val', 'mr-mult',
    ...[1, 2, 3, 4].flatMap(i => [`mr-p${i}-op`, `mr-p${i}-val`, `mr-p${i}-pred`]), 'mr-p-else',
    ...[1, 2, 3].flatMap(i => [`mr-r${i}-lop`, `mr-r${i}-lval`, `mr-r${i}-rop`, `mr-r${i}-rval`, `mr-r${i}-side`]), 'mr-r-else', 'mr-an-on', 'mr-an-sample', 'mr-an-min',
    'mr-sp-on', 'mr-sp-auto', 'mr-sp-sample', 'mr-sp-minlen', 'mr-sp-edge', 'mr-sp-obs'];

var btnToggleAutoMagic = pkEl('btn-toggle-auto-magic');
var btnBuyMagic = pkEl('btn-buy-magic');
var btnResetMagic = pkEl('btn-reset-magic');
var isAutoTradingMagic = false;
var mrRun = null;                 // live state of the current auto run
var mrOpen = false;               // a trade is open, so don't start another
var mrRunId = 0;
var mrStats = { w: 0, l: 0, net: 0 };
var mrStopReason = '';
var mrLastDigit = null;
var mrErrorsInRow = 0;
var mrWatchdog = null;
const mrActive = new Map();       // contract_id -> { auto, token, runId }
const mrPending = new Map();      // token -> runId (null for manual buys)

function mrOnTick(digit) { mrLastDigit = digit; }

const mrSel = (id, fb) => { const el = pkEl(id); return el && el.value ? el.value : fb; };
const mrInt = (id, fb) => { const v = parseInt(pkEl(id) && pkEl(id).value, 10); return Number.isFinite(v) ? v : fb; };

function mrReadConfig() {
    const cfg = {
        stake: pkNum('mr-stake', 5), winStake: pkNum('mr-win-stake', 5), ticks: mrInt('mr-ticks', 1),
        expected: pkNum('mr-expected', 30), stopLoss: pkNum('mr-stoploss', 500), runs: mrInt('mr-runs', 150),
        recOp: mrSel('mr-rec-op', '>='), recVal: pkNum('mr-rec-val', 1), mult: pkNum('mr-mult', 2.2),
        pred: [1, 2, 3, 4].map(i => ({ op: mrSel(`mr-p${i}-op`, '='), val: pkNum(`mr-p${i}-val`, 0), pred: mrInt(`mr-p${i}-pred`, 5) })),
        predElse: mrInt('mr-p-else', 5),
        rules: [1, 2, 3].map(i => ({ lop: mrSel(`mr-r${i}-lop`, '='), lval: pkNum(`mr-r${i}-lval`, 0), rop: mrSel(`mr-r${i}-rop`, '>='), rval: pkNum(`mr-r${i}-rval`, 1), side: mrSel(`mr-r${i}-side`, 'DIGITUNDER') })),
        ruleElse: mrSel('mr-r-else', 'DIGITUNDER'),
        anOn: !!(pkEl('mr-an-on') && pkEl('mr-an-on').checked),
        anSample: Math.min(1000, Math.max(30, mrInt('mr-an-sample', 100))),
        anMin: Math.min(95, Math.max(30, pkNum('mr-an-min', 60))),
        spOn: !!(pkEl('mr-sp-on') && pkEl('mr-sp-on').checked),
        spAuto: !(pkEl('mr-sp-auto') && !pkEl('mr-sp-auto').checked),
        spSample: Math.min(2000, Math.max(60, mrInt('mr-sp-sample', 300))),
        spMinLen: Math.min(8, Math.max(1, mrInt('mr-sp-minlen', 2))),
        spEdge: Math.min(30, Math.max(0, pkNum('mr-sp-edge', 8))),
        spObs: Math.min(200, Math.max(3, mrInt('mr-sp-obs', 12)))
    };
    cfg.stake = pkRound2(cfg.stake); cfg.winStake = pkRound2(cfg.winStake);
    if (!(cfg.stake >= 0.35)) cfg.error = 'Stake must be at least 0.35.';
    else if (!(cfg.winStake >= 0.35)) cfg.error = 'Win Stake must be at least 0.35.';
    else if (!(cfg.ticks >= 1 && cfg.ticks <= 10)) cfg.error = 'Duration must be 1 to 10 ticks.';
    else if (!(cfg.runs >= 1)) cfg.error = 'Runs must be at least 1.';
    else if (!(cfg.mult > 0)) cfg.error = 'The recovery multiplier must be above 0.';
    else if ([...cfg.pred.map(p => p.pred), cfg.predElse].some(p => p < 0 || p > 9)) cfg.error = 'Every prediction digit must be between 0 and 9.';
    return cfg;
}

// Trade options block: test Loss against each row in turn, first match wins.
function mrPrediction(cfg, loss) {
    for (const row of cfg.pred) if (MR_OPS[row.op](loss, row.val)) return row.pred;
    return cfg.predElse;
}
// Purchase conditions block: if / else-if / else, first match wins.
function mrChooseSide(cfg, loss, rnd) {
    for (const r of cfg.rules) if (MR_OPS[r.lop](loss, r.lval) && MR_OPS[r.rop](rnd, r.rval)) return r.side;
    return cfg.ruleElse;
}


// ----- Pre-trade analysis (gate in front of every Magic Recovery trade) -----
// Looks at the recent last-digit history for the exact contract about to be bought and scores it 0-100.
// The trade only goes ahead on GO. Checks: long/mid/short hit-rate against the theoretical rate (z-scores),
// whether price is sitting in a run of losing digits right now, how many of the last 5 ticks were losers,
// and whether the edge has been steady across recent blocks of ticks.
// =====================================================================================================
// SPIKE REVERSAL ANALYSER - shared by Even/Odd Martingale and Magic Recovery.
// Turns the recent digits into a 0/1 sequence, cuts it into runs ("spikes"), and learns THIS market's habit:
// how long spikes of the current kind usually last and how often a spike of the current length stops
// (the "hazard"). It says GO only when the spike has reached its usual length, has been seen enough times
// to trust, and the market's own stop-rate at that length beats the normal reversal rate by your edge.
// Note: digits from the synthetic indices are random, so a large edge only shows up if the market really has
// that habit. The panel shows the numbers so you can judge it.
// =====================================================================================================

// =====================================================================================================
// SMART AUTO-DECISION ENGINE - shared by Even/Odd Martingale and Magic Recovery.
// No settings to tune. It reads the market as a state machine: "what is the current run (kind + length)?"
// and asks the market's own history "what usually came next from this state?". Then it validates itself:
//   1. It replays the last ~300 ticks as if live (walk-forward, using only data available at each moment) for
//      several look-back windows (100/200/400/800 ticks) and measures how each window's rule would have done.
//   2. It adopts the window that has been working best - but only if that record is statistically convincing.
//   3. It buys only if the CURRENT state also shows a convincing lean in the adopted window.
// Direction is decided by the data: after a spike it may buy the reversal OR the continuation, whichever the
// market has actually been doing. If the market shows no usable behaviour right now, it stays out.
// =====================================================================================================
const SM_WINDOWS = [100, 200, 400, 800];
const SM_MIN_TICKS = 200, SM_BACKTEST = 300, SM_MIN_BETS = 12, SM_Z_BT = 1.5, SM_Z_STATE = 1.5, SM_MIN_OBS = 12, SM_MARGIN = 0.03;
var smCache = { key: '', out: null };

function smTable(bits) {
    const N = bits.length;
    const st = new Int8Array(N);
    let L = 0, prev = -1;
    for (let i = 0; i < N; i++) { L = bits[i] === prev ? L + 1 : 1; prev = bits[i]; st[i] = bits[i] * 8 + Math.min(L, 8) - 1; }
    const cN = [], cK = [];
    for (let s = 0; s < 16; s++) { cN.push(new Int32Array(N + 1)); cK.push(new Int32Array(N + 1)); }
    for (let j = 0; j < N; j++) {
        for (let s = 0; s < 16; s++) { cN[s][j + 1] = cN[s][j]; cK[s][j + 1] = cK[s][j]; }
        if (j < N - 1) { cN[st[j]][j + 1]++; if (bits[j + 1] === 1) cK[st[j]][j + 1]++; }
    }
    return { N, st, cN, cK };
}
function smEstimate(T, t, w, base) {
    const s = T.st[t], a = Math.max(0, t - w);
    const n = T.cN[s][t] - T.cN[s][a], k = T.cK[s][t] - T.cK[s][a];
    const rate = n ? k / n : base;
    return { s, n, k, rate, p: (k + 4 * base) / (n + 4), z: n ? (rate - base) / Math.sqrt(Math.max(1e-9, base * (1 - base)) / n) : 0 };
}
// bet 1 = "next outcome is a 1", 0 = "next outcome is a 0" (parity only), null = no signal
function smBet(est, parity, base) {
    if (est.n < SM_MIN_OBS) return null;
    if (est.z >= SM_Z_STATE && est.p - base >= SM_MARGIN) return 1;
    if (parity && est.z <= -SM_Z_STATE && base - est.p >= SM_MARGIN) return 0;
    return null;
}
// bits: 1 = the outcome you want (even digit / winning digit). base: its normal probability.
// parity: true = may bet either way (Even/Odd); false = may only bet on the 1 side (Magic Recovery).
function smDecide(bits, base, parity) {
    const res = { ready: false, go: false, bet: null, reasons: [], n: bits.length, base };
    if (bits.length < SM_MIN_TICKS) {
        const tooSmall = typeof digitStatSize === 'function' && digitStatSize() < SM_MIN_TICKS;
        res.reasons.push(tooSmall ? `Digit Stats size is ${digitStatSize()} - set it to 500 or more so the smart mode has enough ticks` : `collecting data (${bits.length}/${SM_MIN_TICKS} ticks)`);
        res.verdictText = `WAIT - ${res.reasons[0]}`; return res;
    }
    res.ready = true;
    const T = smTable(bits), N = T.N, last = N - 1;
    const tStart = Math.max(60, N - 1 - SM_BACKTEST);
    let best = null;
    const tMid = Math.floor((tStart + N - 2) / 2);
    for (const w of SM_WINDOWS) {
        let bets = 0, hits = 0, exp = 0, vr = 0;
        const h = [{ bets: 0, hits: 0, exp: 0 }, { bets: 0, hits: 0, exp: 0 }];
        for (let t = tStart; t <= N - 2; t++) {
            const b = smBet(smEstimate(T, t, w, base), parity, base);
            if (b === null) continue;
            bets++;
            const p = b === 1 ? base : 1 - base;
            exp += p; vr += p * (1 - p);
            const hit = bits[t + 1] === b;
            if (hit) hits++;
            const half = h[t < tMid ? 0 : 1];
            half.bets++; half.exp += p; if (hit) half.hits++;
        }
        const z = vr > 0 ? (hits - exp) / Math.sqrt(vr) : 0;
        const cand = { w, bets, hits, z, rate: bets ? hits / bets : 0, exp, h1: h[0], h2: h[1] };
        cand.consistent = h[0].bets >= 4 && h[1].bets >= 4 && h[0].hits > h[0].exp && h[1].hits > h[1].exp;   // worked in BOTH halves of the replay
        if (bets >= SM_MIN_BETS && (!best || cand.z > best.z)) best = cand;
    }
    const cur = { v: bits[last], L: (() => { let l = 0; for (let i = last; i >= 0 && bits[i] === bits[last]; i--) l++; return l; })() };
    res.cur = cur;
    if (!best) { res.reasons.push(`no look-back window has produced enough trade signals in the last ${Math.min(SM_BACKTEST, N)} ticks`); res.verdictText = `WAIT - ${res.reasons[0]}`; return res; }
    res.bt = best;
    const pc = v => (v * 100).toFixed(0) + '%';
    const btText = `last ${Math.min(SM_BACKTEST, N)} ticks replayed (window ${best.w}): ${best.hits}/${best.bets} right (${pc(best.rate)} vs ${pc(best.exp / best.bets)} normal, z ${best.z >= 0 ? '+' : ''}${best.z.toFixed(1)})`;
    res.reasons.push(btText);
    if (best.z < SM_Z_BT) { res.verdictText = `WAIT - the market has shown no dependable pattern lately (${best.hits}/${best.bets} right, z ${best.z.toFixed(1)}; need +${SM_Z_BT})`; return res; }
    const est = smEstimate(T, last, best.w, base);
    res.est = est;
    res.reasons.unshift(`now: ${cur.L} in a row; from this state the market went the wanted way ${est.k}/${est.n} times (${pc(est.rate)}, z ${est.z >= 0 ? '+' : ''}${est.z.toFixed(1)})`);
    const b = smBet(est, parity, base);
    if (b === null) { res.verdictText = `WAIT - pattern is working lately but this moment gives no clear lean (${est.k}/${est.n} from this state)`; return res; }
    res.bet = b; res.go = true;
    res.verdictText = 'GO';
    return res;
}

function srRuns(bits) {
    const runs = [];
    for (const b of bits) {
        const last = runs[runs.length - 1];
        if (last && last.v === b) last.len++; else runs.push({ v: b, len: 1 });
    }
    return runs;
}
// bits: 0/1 sequence (newest last). h0: normal chance that a run stops on any given tick.
// opt: { minLen, edge (points), minObs }. onlyVal: if set, only spikes of that value count (else the current run's kind).
function srAnalyze(bits, h0, opt, onlyVal) {
    const res = { ready: false, go: false, n: bits.length, reasons: [], h0 };
    if (bits.length < 60) { res.reasons.push(`collecting data (${bits.length}/60 ticks)`); return res; }
    res.ready = true;
    const runs = srRuns(bits);
    const cur = runs[runs.length - 1];
    res.v = cur.v; res.L = cur.len;
    if (onlyVal !== undefined && cur.v !== onlyVal) { res.notSpike = true; res.reasons.push('not inside a spike right now'); return res; }
    const lens = runs.slice(0, -1).filter(r => r.v === cur.v).map(r => r.len);
    res.spikes = lens.filter(l => l >= opt.minLen).length;
    // typical spike = the most common length among spikes that reached the minimum length
    const hist = {};
    lens.filter(l => l >= opt.minLen).forEach(l => { hist[l] = (hist[l] || 0) + 1; });
    let typical = opt.minLen, best = 0;
    Object.keys(hist).forEach(k => { if (hist[k] > best || (hist[k] === best && Number(k) > typical)) { best = hist[k]; typical = Number(k); } });
    res.typical = Math.max(opt.minLen, typical);
    res.maxSeen = lens.length ? Math.max(...lens) : 0;
    res.reached = lens.filter(l => l >= cur.len).length;      // spikes that got at least this long
    res.ended = lens.filter(l => l === cur.len).length;       // ...and stopped exactly here
    res.hazard = (res.ended + 4 * h0) / (res.reached + 4);    // shrunk toward the normal rate so small samples can't fool it
    res.edge = (res.hazard - h0) * 100;
    res.z = res.reached ? (res.ended / res.reached - h0) / Math.sqrt(Math.max(1e-9, h0 * (1 - h0)) / res.reached) : 0;
    const pc = v => (v * 100).toFixed(0) + '%';
    res.reasons.push(`current spike ${res.L} long (normal reversal chance ${pc(h0)})`);
    res.reasons.push(`this market's spikes usually run ${res.typical} (longest ${res.maxSeen}), ${res.spikes} seen`);
    res.reasons.push(`spikes reaching ${res.L}: ${res.reached}, stopped there: ${res.ended} -> reversal rate ${pc(res.hazard)} (edge ${res.edge >= 0 ? '+' : ''}${res.edge.toFixed(0)} pts, z ${res.z >= 0 ? '+' : ''}${res.z.toFixed(1)})`);
    const why = [];
    if (res.L < opt.minLen) why.push(`spike shorter than ${opt.minLen}`);
    if (res.L < res.typical) why.push(`hasn't reached the usual ${res.typical}`);
    if (res.reached < opt.minObs) why.push(`only ${res.reached} similar spikes seen (need ${opt.minObs})`);
    if (res.edge < opt.edge) why.push(`edge ${res.edge.toFixed(0)} pts is under ${opt.edge}`);
    res.why = why;
    res.go = why.length === 0;
    return res;
}
function srVerdictText(a, label) {
    if (!a.ready) return `WAIT - ${a.reasons[0]}`;
    if (a.notSpike) return `WAIT - no ${label} spike right now`;
    return a.go ? `GO - ${label} spike of ${a.L} should reverse: ${(a.hazard * 100).toFixed(0)}% market reversal rate (edge +${a.edge.toFixed(0)} pts)` : `WAIT - ${label} spike of ${a.L}: ${a.why.join('; ')}`;
}

function mrWinDigits(side, barrier) {
    const out = [];
    for (let d = 0; d <= 9; d++) if (side === 'DIGITOVER' ? d > barrier : d < barrier) out.push(d);
    return out;
}
function mrPlan(cfg, loss, rnd) {
    const side = mrChooseSide(cfg, loss, rnd);
    const predicted = mrPrediction(cfg, loss);
    const isOver = side === 'DIGITOVER';
    const barrier = isOver ? Math.min(8, predicted) : Math.max(1, predicted);   // Deriv only accepts Over 0-8 and Under 1-9
    return { side, predicted, barrier, isOver, rnd, word: isOver ? 'Over' : 'Under' };
}
function mrAnalyze(plan, cfg) {
    const all = digitStatDigits;
    const wins = mrWinDigits(plan.side, plan.barrier);
    const isWin = d => wins.includes(d);
    const p0 = wins.length / 10;
    const res = { plan, wins, p0, n: all.length, ready: false, go: false, score: 0, reasons: [], veto: '' };
    if (all.length < 30) { res.reasons.push(`collecting data (${all.length}/30 ticks)`); return res; }
    res.ready = true;
    const take = n => all.slice(-Math.min(n, all.length));
    const rate = a => a.filter(isWin).length / a.length;
    const z = (obs, n) => (obs - p0) / Math.sqrt(Math.max(1e-9, p0 * (1 - p0)) / n);
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const longA = take(cfg.anSample), midA = take(30), shortA = take(10), last5 = take(5);
    res.rL = rate(longA); res.rM = rate(midA); res.rS = rate(shortA);
    res.nL = longA.length;
    res.zL = z(res.rL, longA.length); res.zM = z(res.rM, midA.length); res.zS = z(res.rS, shortA.length);
    // trailing run of losing digits
    let endLoss = 0;
    for (let i = all.length - 1; i >= 0 && !isWin(all[i]); i--) endLoss++;
    res.endLoss = endLoss;
    res.last5Loss = last5.filter(d => !isWin(d)).length;
    // steadiness: win-rate of up to 5 consecutive blocks of 20 ticks (newest first)
    const blocks = [];
    for (let b = 0; b < 5 && all.length >= (b + 1) * 20; b++) blocks.push(rate(all.slice(all.length - (b + 1) * 20, all.length - b * 20)));
    res.blocksOk = blocks.filter(r => r >= p0 - 0.05).length;
    res.blocks = blocks.length;
    // sub-scores (0-100)
    const sLong = clamp(50 + 25 * res.zL, 0, 100);
    const sMid = clamp(50 + 25 * res.zM, 0, 100);
    const sShort = clamp(50 + 25 * res.zS, 0, 100);
    const sEntry = cfg.spOn ? 100 : (endLoss === 0 ? 100 : endLoss === 1 ? 60 : endLoss === 2 ? 30 : 5);
    const sSteady = res.blocks ? res.blocksOk / res.blocks * 100 : 50;
    const sHeat = cfg.spOn ? 100 : [100, 80, 50, 20, 0, 0][res.last5Loss];
    res.score = Math.round(sLong * 0.25 + sMid * 0.15 + sShort * 0.10 + sEntry * 0.15 + sSteady * 0.15 + sHeat * 0.20);
    // hard vetoes
    if (res.zL <= -1.5) res.veto = `hit rate over ${res.nL} ticks is well below normal`;
    else if (!cfg.spOn && endLoss >= 3) res.veto = `${endLoss} losing digits in a row right now`;
    else if (!cfg.spOn && res.last5Loss >= 4) res.veto = `${res.last5Loss} of the last 5 digits were losers`;
    res.go = !res.veto && res.score >= cfg.anMin;
    // plain-English reasons
    const pc = v => (v * 100).toFixed(0) + '%';
    res.reasons.push(`win digits ${wins.join(',')} (${pc(p0)} expected)`);
    res.reasons.push(`last ${res.nL}: ${pc(res.rL)} (z ${res.zL >= 0 ? '+' : ''}${res.zL.toFixed(1)}), last 30: ${pc(res.rM)}, last 10: ${pc(res.rS)}`);
    res.reasons.push(endLoss === 0 ? 'latest digit is a winner' : `${endLoss} losing digit${endLoss > 1 ? 's' : ''} in a row`);
    res.reasons.push(`${res.blocksOk}/${res.blocks} recent 20-tick blocks at or above normal`);
    if (res.veto) res.reasons.push(`VETO: ${res.veto}`);
    return res;
}
var mrLastAnalysis = null;
var mrWaitCount = 0;
var mrSpikeLast = null;

// For the contract about to be bought, a spike is a run of LOSING digits (e.g. 7,8,9 for Under 7).
// GO when that spike has reached this market's usual length and the market usually snaps back by then.
function mrSmartCheck(plan) {
    const wins = mrWinDigits(plan.side, plan.barrier);
    const key = 'm|' + marketDropdown.value + '|' + plan.side + plan.barrier + '|' + digitStatSeq + '|' + digitStatDigits.length;
    if (smCache.key === key) return smCache.out;
    const a = smDecide(digitStatDigits.map(d => (wins.includes(d) ? 1 : 0)), wins.length / 10, false);   // 1 = winning digit
    a.plan = plan; a.spikeName = 'losing-digit';
    if (a.go) {
        a.verdictText = `GO - ${plan.word} ${plan.barrier}: after ${a.cur.L} ${a.cur.v === 1 ? 'winning' : 'losing'} digit${a.cur.L > 1 ? 's' : ''} in a row the market produced a winner ${a.est.k}/${a.est.n} times; rule proven ${a.bt.hits}/${a.bt.bets} on the last ${Math.min(SM_BACKTEST, a.n)} ticks`;
        a.summary = `${a.cur.L} ${a.cur.v === 1 ? 'winning' : 'losing'} in a row, winner followed ${a.est.k}/${a.est.n} from this state, rule ${a.bt.hits}/${a.bt.bets} (z ${a.bt.z.toFixed(1)})`;
    }
    smCache = { key, out: a };
    return a;
}

function mrSpikeCheck(plan, cfg) {
    if (cfg.spAuto) { const a = mrSmartCheck(plan); mrSpikeLast = a; return a; }
    const wins = mrWinDigits(plan.side, plan.barrier);
    const bits = digitStatDigits.slice(-cfg.spSample).map(d => wins.includes(d) ? 0 : 1);   // 1 = losing digit
    const a = srAnalyze(bits, wins.length / 10, { minLen: cfg.spMinLen, edge: cfg.spEdge, minObs: cfg.spObs }, 1);
    a.plan = plan;
    a.spikeName = 'losing-digit';
    mrSpikeLast = a;
    return a;
}

// Paints the analysis block in the Magic Recovery tab.
function mrRenderSpike(cfg, lossNow, running) {
    ['mr-sp-sample', 'mr-sp-minlen', 'mr-sp-edge', 'mr-sp-obs'].forEach(id => { const el = pkEl(id); if (el) el.disabled = running || (cfg.spOn && cfg.spAuto); });
    if (!pkEl('mr-sp-verdict')) return;
    if (!cfg.spOn) { pkSetText('mr-sp-verdict', 'Spike Reversal OFF', 'system-msg'); pkSetText('mr-sp-detail', '', 'system-msg'); return; }
    const plan = mrPlan(cfg, lossNow, 5);
    const a = (running && mrSpikeLast && mrSpikeLast.plan.side === plan.side && mrSpikeLast.plan.barrier === plan.barrier) ? mrSpikeLast : mrSpikeCheck(plan, cfg);
    pkSetText('mr-sp-verdict', `${plan.word} ${plan.barrier}: ${cfg.spAuto && a.verdictText ? a.verdictText : srVerdictText(a, 'losing-digit')}`, a.go ? 'success-msg' : 'system-msg');
    pkSetText('mr-sp-detail', a.ready && !a.notSpike ? a.reasons.join(' | ') : '', 'system-msg');
}

function mrRenderAnalysis(cfg, lossNow, running) {
    mrRenderSpike(cfg, lossNow, running);
    if (!pkEl('mr-an-verdict')) return;
    if (!cfg.anOn) {
        pkSetText('mr-an-verdict', 'Analysis OFF - trades go out without a check', 'error-msg');
        pkSetText('mr-an-detail', '', 'system-msg');
        const dg = pkEl('mr-an-digits'); if (dg) dg.innerHTML = '';
        return;
    }
    const plan = mrPlan(cfg, lossNow, 5);          // preview uses a typical Random; the live trade rolls its own
    const an = (running && mrLastAnalysis && mrLastAnalysis.plan.side === plan.side && mrLastAnalysis.plan.barrier === plan.barrier) ? mrLastAnalysis : mrAnalyze(plan, cfg);
    if (!an.ready) { pkSetText('mr-an-verdict', `WAIT - ${an.reasons[0]}`, 'system-msg'); pkSetText('mr-an-detail', '', 'system-msg'); return; }
    pkSetText('mr-an-verdict', `${an.go ? 'GO' : 'WAIT'} - ${plan.word} ${plan.barrier}: score ${an.score}/100 (needs ${cfg.anMin}+)${an.veto ? ' | veto: ' + an.veto : ''}`, an.go ? 'success-msg' : 'error-msg');
    pkSetText('mr-an-detail', an.reasons.filter(r => !r.startsWith('VETO')).join(' | '), 'system-msg');
    const dg = pkEl('mr-an-digits');
    if (dg) dg.innerHTML = digitStatDigits.slice(-30).map(d => `<span style="display:inline-block;width:19px;text-align:center;border-radius:4px;font-size:.72rem;font-weight:700;padding:1px 0;margin:1px;background:${an.wins.includes(d) ? 'rgba(52,211,153,.22)' : 'rgba(244,63,94,.28)'};color:${an.wins.includes(d) ? 'var(--accent-green)' : 'var(--accent-red)'};">${d}</span>`).join('');
}

function mrBuy(auto, contractType, barrier, stake, ticks) {
    const token = pkNewToken('MAGIC_', auto);
    challengeBatchExpectedCounts[token] = 1;   // lets the Session Tracker / Challenge Mode count it
    optionsWebSocket.send(JSON.stringify({
        "buy": 1, "price": stake, "subscribe": 1,
        "parameters": {
            "amount": stake, "basis": "stake", "contract_type": contractType,
            "currency": currencyText.textContent || "USD",
            "duration": ticks, "duration_unit": "t",
            "underlying_symbol": marketDropdown.value,
            "barrier": String(barrier)
        },
        "passthrough": { "bulkRunId": token }
    }));
    return token;
}

function handleMagicTick() {
    if (!isAutoTradingMagic || mrOpen || !mrRun) return;
    mrFire(true);
}

function mrFire(auto) {
    if (isTradingLocked()) { logToConsole(tradingLockMessage(), "error-msg"); return false; }
    if (!pkWsOpen()) { logToConsole("Error: Real-time stream must be connected before running trades.", "error-msg"); return false; }
    if (!marketDropdown.value) { logToConsole("[Magic Recovery] Pick a market first.", "error-msg"); return false; }
    let cfg, stake, loss;
    if (auto) { cfg = mrRun.cfg; stake = mrRun.stake; loss = mrRun.loss; }
    else {
        cfg = mrReadConfig();
        if (cfg.error) { logToConsole(`[Magic Recovery] ${cfg.error}`, "error-msg"); return false; }
        stake = cfg.stake; loss = 0;
    }
    // Purchase conditions: Random 0-9 -> Over/Under and prediction digit, exactly as in the blocks.
    const rnd = Math.floor(Math.random() * 10);
    const plan = mrPlan(cfg, loss, rnd);
    const { side, predicted, barrier, isOver, word } = plan;

    // Spike reversal: only buy right after a spike of losing digits has reached this market's usual length.
    if (cfg.spOn) {
        const sp = mrSpikeCheck(plan, cfg);
        if (!sp.go) {
            mrWaitCount++;
            if (mrWaitCount === 1 || mrWaitCount % 10 === 0 || !auto) {
                logToConsole(`[Magic Recovery] ${cfg.spAuto ? 'Smart analysis' : 'Spike analysis'} for ${word} ${barrier}: ${cfg.spAuto && sp.verdictText ? sp.verdictText : srVerdictText(sp, 'losing-digit')}.${auto ? ` Checking again every tick (${mrWaitCount} so far).` : ''}`, "system-msg");
            }
            mrNext = `${word} ${barrier} | waiting for a spike reversal`;
            mrRender();
            return false;
        }
        logToConsole(`[Magic Recovery] ${cfg.spAuto ? 'Smart decision' : 'Spike reversal GO'} for ${word} ${barrier}: ${cfg.spAuto && sp.summary ? sp.summary : sp.reasons.join('; ')}.`, "success-msg");
    }
    // Pre-trade analysis: the trade only goes out on GO, otherwise wait for the next tick and look again.
    if (cfg.anOn) {
        const an = mrAnalyze(plan, cfg);
        mrLastAnalysis = an;
        if (!an.go) {
            mrWaitCount++;
            if (mrWaitCount === 1 || mrWaitCount % 10 === 0 || !auto) {
                logToConsole(`[Magic Recovery] Analysis says WAIT for ${word} ${barrier}: ${an.ready ? `score ${an.score}/100 (needs ${cfg.anMin}+)${an.veto ? ', ' + an.veto : ''}` : an.reasons[0]}.${auto ? ` Checking again every tick (${mrWaitCount} so far).` : ''}`, "system-msg");
            }
            mrNext = `${word} ${barrier} | waiting for analysis`;
            mrRender();
            return false;
        }
        logToConsole(`[Magic Recovery] Analysis GO for ${word} ${barrier}: score ${an.score}/100. ${an.reasons.slice(0, 4).join('; ')}.`, "success-msg");
    }
    mrWaitCount = 0;
    logToConsole("[Magic Recovery] Magic Recovery", "system-msg");
    logToConsole(`[Magic Recovery] Last Digit >> ${mrLastDigit === null ? '--' : mrLastDigit}`, "system-msg");
    if (barrier !== predicted) logToConsole(`[Magic Recovery] Deriv does not allow ${word} ${predicted}; using ${barrier} instead.`, "error-msg");
    logToConsole(`[Magic Recovery] Now Trading ${word} ${barrier} (Random ${rnd}, Loss ${loss})`, "success-msg");

    const token = mrBuy(auto, side, barrier, stake, cfg.ticks);
    mrPending.set(token, auto ? mrRunId : null);
    mrNext = `${word} ${barrier} | $${stake.toFixed(2)}`;
    if (auto) {
        mrOpen = true;
        clearTimeout(mrWatchdog);
        const runId = mrRunId;
        mrWatchdog = setTimeout(() => {
            if (mrOpen && runId === mrRunId) {
                mrOpen = false;
                logToConsole("[Magic Recovery] The trade didn't report back in time - releasing it.", "error-msg");
                mrRender();
            }
        }, cfg.ticks * 3000 + 25000);
    }
    logToConsole(`[Magic Recovery] ${auto ? 'Auto' : 'Manual'}: ${word} ${barrier}, $${stake.toFixed(2)}, ${cfg.ticks} tick${cfg.ticks > 1 ? 's' : ''}.`, "success-msg");
    mrRender();
    return true;
}
var mrNext = '--';

function mrOnReceipt(contractId, token) {
    const runId = mrPending.get(token);
    mrPending.delete(token);
    mrActive.set(contractId, { auto: token.startsWith('MAGIC_A_'), token, runId: runId === undefined ? null : runId });
    mrErrorsInRow = 0;
}

function mrHandleBuyError(incoming) {
    const token = incoming.echo_req.passthrough.bulkRunId;
    delete challengeBatchExpectedCounts[token];
    const runId = mrPending.get(token);
    mrPending.delete(token);
    if (token.startsWith('MAGIC_A_') && runId === mrRunId && isAutoTradingMagic) {
        // "Restart last trade on error": release the gate so the next tick tries again.
        mrOpen = false;
        mrErrorsInRow++;
        if (mrErrorsInRow >= 3) mrStop(`Deriv rejected ${mrErrorsInRow} buys in a row (${incoming.error.message})`);
    }
    mrRender();
}

function mrOnSettled(contract) {
    const info = mrActive.get(contract.contract_id);
    if (!info) return;
    mrActive.delete(contract.contract_id);
    const profit = parseFloat(contract.profit);
    const p = Number.isFinite(profit) ? profit : 0;
    const won = contract.status === 'won';
    mrStats.net += p;
    if (won) mrStats.w++; else mrStats.l++;

    const live = info.auto && info.runId === mrRunId && isAutoTradingMagic && mrRun;
    if (!live) { mrRender(); return; }

    clearTimeout(mrWatchdog);
    mrOpen = false;
    const run = mrRun, cfg = run.cfg;
    run.net += p;
    run.trades++;
    run.runsCounter++;                                   // set runsCounter to runsCounter + 1

    if (won) {                                           // Result is Win
        run.wins++;
        run.stake = cfg.winStake;
        run.loss = 0;
    } else {                                             // Result is Loss
        run.losses++;
        run.loss += 1;
        if (MR_OPS[cfg.recOp](run.loss, cfg.recVal)) run.stake = Math.max(0.35, pkRound2(Math.abs(p) * cfg.mult));
    }
    logToConsole(`[Magic Recovery] ${won ? 'Won' : 'Lost'} ${pkMoney(p)} | total ${pkMoney(run.net)} | Loss counter ${run.loss} | next stake $${run.stake.toFixed(2)} | run ${run.runsCounter}/${cfg.runs}.`, won ? "success-msg" : "error-msg");

    if (!won) {
        if (run.net < 0 && Math.abs(run.net) >= cfg.stopLoss) {
            logToConsole(`[Magic Recovery] Total Loss $${run.net.toFixed(2)}`, "error-msg");
            return mrStop(`Stop Loss Reached!!! $${run.net.toFixed(2)}`);
        }
    } else if (run.net >= cfg.expected) {
        logToConsole(`[Magic Recovery] Total Profit $${run.net.toFixed(2)}`, "success-msg");
        return mrStop(`Magic Recovery Congratulations $${run.net.toFixed(2)}`);
    }
    if (run.runsCounter >= cfg.runs) return mrStop(`all ${cfg.runs} runs completed`);
    mrRender();                                          // otherwise: Trade again on the next tick
}

function mrStop(reason) {
    mrStopReason = reason;
    logToConsole(`[Magic Recovery] Auto-mode stopped - ${reason}.`, "system-msg");
    toggleAutoMagic(false);
}

function toggleAutoMagic(state) {
    if (!btnToggleAutoMagic) return;
    if (!state && !isAutoTradingMagic) return;
    if (state) {
        if (isAutoTradingMagic) return;
        if (isTradingLocked()) { logToConsole(tradingLockMessage(), "error-msg"); return; }
        if (!pkWsOpen()) { logToConsole("Error: Real-time stream must be connected before running trades.", "error-msg"); return; }
        if (!marketDropdown.value) { logToConsole("[Magic Recovery] Pick a market first.", "error-msg"); return; }
        const cfg = mrReadConfig();
        if (cfg.error) { logToConsole(`[Magic Recovery] ${cfg.error}`, "error-msg"); return; }
        mrRunId++;
        // Run once at start: runsCounter = 0, Stake = Stake, Loss = 0
        mrRun = { cfg, net: 0, trades: 0, wins: 0, losses: 0, runsCounter: 0, loss: 0, stake: cfg.stake };
        mrOpen = false; mrErrorsInRow = 0; mrStopReason = ''; mrWaitCount = 0; mrLastAnalysis = null; mrSpikeLast = null;
        clearTimeout(mrWatchdog);
    }
    isAutoTradingMagic = state;
    btnToggleAutoMagic.textContent = state ? "Stop Magic Recovery" : "Start Magic Recovery";
    btnToggleAutoMagic.classList.toggle('stream-active', state);
    MR_INPUT_IDS.forEach(id => { const el = pkEl(id); if (el) el.disabled = state; });
    if (state) {
        const c = mrRun.cfg;
        logToConsole(`[Magic Recovery] Started: $${c.stake.toFixed(2)} stake, win stake $${c.winStake.toFixed(2)}, ${c.ticks} tick${c.ticks > 1 ? 's' : ''}, recovery x${c.mult}, expected profit $${c.expected.toFixed(2)}, stop loss $${c.stopLoss.toFixed(2)}, ${c.runs} runs.`, "success-msg");
    } else {
        mrOpen = false;
        clearTimeout(mrWatchdog);
        logToConsole("[Magic Recovery] Stopped." + (mrActive.size ? " Any trade already open will still settle." : ""));
    }
    mrRender();
}

var mrModuleReady = false;
function mrSetReady(isReady) {
    if (!mrModuleReady) return;
    if (btnBuyMagic) btnBuyMagic.disabled = !isReady;
    if (btnToggleAutoMagic) btnToggleAutoMagic.disabled = !isReady;
    if (!isReady) { toggleAutoMagic(false); mrOpen = false; mrRender(); }
}

function mrRender() {
    if (!pkEl('mr-status')) return;
    const running = !!(isAutoTradingMagic && mrRun);
    const cfg = running ? mrRun.cfg : mrReadConfig();
    const run = mrRun;
    const open = pkWsOpen(), locked = isTradingLocked();
    pkSetHint('mr-hint', open, locked);

    let status, cls = 'system-msg';
    if (!open) status = 'OFFLINE - connect the stream';
    else if (running && mrOpen) status = 'TRADE OPEN - waiting for it to settle';
    else if (running && (cfg.anOn || cfg.spOn) && mrWaitCount > 0) { status = cfg.spOn ? 'ANALYZING - waiting for a spike reversal' : 'ANALYZING - waiting for a GO signal'; cls = 'system-msg'; }
    else if (running) { status = 'RUNNING - next trade on the next tick'; cls = 'success-msg'; }
    else if (mrStopReason) { status = `STOPPED - ${mrStopReason}`; cls = 'error-msg'; }
    else { status = 'READY'; cls = 'success-msg'; }
    pkSetText('mr-status', status, cls);

    const stakeNow = running ? run.stake : cfg.stake, lossNow = running ? run.loss : 0;
    pkSetChip('mr-chip-stake', `STAKE: $${(Number.isFinite(stakeNow) ? stakeNow : 0).toFixed(2)}`, lossNow > 0 ? 'warn' : 'ok');
    pkSetChip('mr-chip-loss', `LOSS: ${lossNow}`, lossNow > 0 ? 'bad' : '');
    pkSetChip('mr-chip-runs', `RUNS: ${running ? run.runsCounter : (run ? run.runsCounter : 0)} / ${cfg.runs}`, '');
    if (!cfg.error) {
        const pr = mrPrediction(cfg, lossNow);
        pkSetText('mr-next', `Prediction ${pr} at Loss ${lossNow} | $${stakeNow.toFixed(2)} | ${cfg.ticks} tick${cfg.ticks > 1 ? 's' : ''}${running && mrOpen ? ' | ' + mrNext : ''}`, 'system-msg');
    } else pkSetText('mr-next', cfg.error, 'error-msg');
    pkSetText('mr-digit', mrLastDigit === null ? '--' : String(mrLastDigit), 'system-msg');
    pkSetText('mr-wl', `${mrStats.w} / ${mrStats.l}${run ? ` (this run: ${run.wins} / ${run.losses})` : ''}`, 'system-msg');
    const net = run ? run.net : 0;
    pkSetText('mr-net', `${run ? 'This run ' + pkMoney(net) + ' | ' : ''}All time ${pkMoney(mrStats.net)}`, net > 0 ? 'success-msg' : net < 0 ? 'error-msg' : 'system-msg');
    pkSetText('mr-targets', `Expected profit +$${cfg.expected.toFixed(2)} | Stop loss -$${cfg.stopLoss.toFixed(2)}`, 'system-msg');
    mrRenderAnalysis(cfg, lossNow, running);
}

if (btnToggleAutoMagic) btnToggleAutoMagic.addEventListener('click', pkSafe('Magic Recovery', () => toggleAutoMagic(!isAutoTradingMagic)));
if (btnBuyMagic) btnBuyMagic.addEventListener('click', pkSafe('Magic Recovery', () => mrFire(false)));
if (btnResetMagic) btnResetMagic.addEventListener('click', () => {
    mrStats = { w: 0, l: 0, net: 0 };
    mrStopReason = '';
    if (!isAutoTradingMagic) mrRun = null;
    logToConsole("[Magic Recovery] Stats reset.");
    mrRender();
});
MR_INPUT_IDS.forEach(id => { const el = pkEl(id); if (el) el.addEventListener('change', mrRender); });
document.querySelectorAll('.tab-btn[data-target="tab-magic"]').forEach(b => b.addEventListener('click', () => mrRender()));
mrRender();
mrModuleReady = true;
setInterval(() => { if (activeTabId === 'tab-magic') mrRender(); }, 1000);

// =====================================================================================================
// RISK GUARD - stake protection. Sits in front of EVERY buy the app sends (all strategies, manual and auto).
//   * A trade bigger than "max stake per trade" or pushing total open exposure over "max exposure" is blocked
//     and all auto-modes are halted (stops a martingale from chasing).
//   * Trying to stake the whole balance (90%+ of your capital in one trade, or in total) blocks the trade and
//     LOCKS the tool for the chosen number of hours. The lock survives a page refresh.
//   * Tightening a limit is instant. Loosening one only takes effect after a 1 hour wait (no impulse changes).
//   * There is no off switch, and the limits cannot be set above 80% / 85%.
// =====================================================================================================
const RG_KEY = 'risk_guard_v1';
const RG_WHOLE_PCT = 90;            // fixed: staking this much of your capital counts as "the whole balance"
const RG_MAX_TRADE_CAP = 80;        // highest value the per-trade limit may be set to
const RG_MAX_EXPO_CAP = 85;         // highest value the total-exposure limit may be set to
const RG_DELAY_MS = 60 * 60 * 1000; // wait before a loosened limit applies
const RG_DEFAULTS = { maxTradePct: 50, maxExposurePct: 70, lockHours: 24, lockedUntil: 0, lockReason: '', pending: null };
var rgState = null;
var rgOpen = new Map();             // contract_id -> stake still running
var rgPendingStakes = [];           // stakes sent but not yet acknowledged: { stake, at }

function rgLoad() {
    let st = {};
    try { st = JSON.parse(localStorage.getItem(RG_KEY) || '{}') || {}; } catch (e) { st = {}; }
    rgState = Object.assign({}, RG_DEFAULTS, st);
    rgState.maxTradePct = Math.min(RG_MAX_TRADE_CAP, Math.max(5, Number(rgState.maxTradePct) || RG_DEFAULTS.maxTradePct));
    rgState.maxExposurePct = Math.min(RG_MAX_EXPO_CAP, Math.max(5, Number(rgState.maxExposurePct) || RG_DEFAULTS.maxExposurePct));
    rgState.lockHours = Math.max(1, Number(rgState.lockHours) || RG_DEFAULTS.lockHours);
}
function rgSave() { try { localStorage.setItem(RG_KEY, JSON.stringify(rgState)); } catch (e) { /* private mode */ } }

function rgLocked() { return !!(rgState && rgState.lockedUntil && Date.now() < rgState.lockedUntil); }
function rgLockMessage() {
    return `[Risk Guard] Trading is locked until ${new Date(rgState.lockedUntil).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' })} because you tried to stake your whole balance.`;
}

function rgBalance() {
    const v = parseFloat(String(balanceText.textContent).replace(/,/g, ''));
    return Number.isFinite(v) ? v : null;
}
// Stakes already taken out of the balance (running contracts) and stakes sent but not yet confirmed.
function rgOpenStake() { let t = 0; rgOpen.forEach(s => { t += s; }); return t; }
function rgInFlightStake() {
    const now = Date.now();
    rgPendingStakes = rgPendingStakes.filter(p => now - p.at < 15000);
    return rgPendingStakes.reduce((a, p) => a + p.stake, 0);
}
function rgExposure() { return rgOpenStake() + rgInFlightStake(); }

// Keeps track of what is currently at risk. Called for every incoming message.
function rgTrack(incoming) {
    if (!incoming) return;
    if (incoming.msg_type === 'buy' && incoming.buy && incoming.buy.contract_id) {
        rgOpen.set(incoming.buy.contract_id, Number(incoming.buy.buy_price) || 0);
        rgPendingStakes.shift();
    } else if (incoming.msg_type === 'buy' && incoming.error) {
        rgPendingStakes.shift();
    } else if (incoming.msg_type === 'proposal_open_contract' && incoming.proposal_open_contract) {
        const c = incoming.proposal_open_contract;
        if (!c.contract_id) return;
        if (c.status === 'won' || c.status === 'lost' || c.is_sold) rgOpen.delete(c.contract_id);
        else if (!rgOpen.has(c.contract_id) && Number(c.buy_price) > 0) rgOpen.set(c.contract_id, Number(c.buy_price));
    }
}

// Returns null if the buy may go ahead, or { whole, message } if it must be stopped.
function rgCheckBuy(req) {
    if (rgLocked()) return { whole: false, locked: true, message: rgLockMessage() };
    const stake = Number(req.price !== undefined ? req.price : (req.parameters && req.parameters.amount));
    if (!Number.isFinite(stake) || stake <= 0) return null;
    const bal = rgBalance();
    if (bal === null) return null;                       // balance not known yet: nothing to measure against
    const exposure = rgExposure();
    const capital = bal + rgOpenStake();                 // running stakes are already out of the balance; in-flight ones are not yet
    if (capital <= 0) return null;
    const total = exposure + stake;
    const money = v => '$' + v.toFixed(2);
    if (stake >= (bal - rgInFlightStake()) * RG_WHOLE_PCT / 100 || total >= capital * RG_WHOLE_PCT / 100) {
        return { whole: true, message: `Stake ${money(stake)} would put ${money(total)} of your ${money(capital)} capital at risk (${(total / capital * 100).toFixed(0)}%). That is your whole balance.` };
    }
    if (stake > capital * rgState.maxTradePct / 100) {
        return { whole: false, message: `Stake ${money(stake)} is above your per-trade limit of ${rgState.maxTradePct}% of capital (${money(capital * rgState.maxTradePct / 100)} of ${money(capital)}).` };
    }
    if (total > capital * rgState.maxExposurePct / 100) {
        return { whole: false, message: `Total at risk would be ${money(total)}, above your ${rgState.maxExposurePct}% exposure limit (${money(capital * rgState.maxExposurePct / 100)} of ${money(capital)}).` };
    }
    return null;
}

function rgTriggerLock(detail) {
    rgState.lockedUntil = Date.now() + rgState.lockHours * 3600000;
    rgState.lockReason = detail;
    rgSave();
    applyTradingLock('guard', true);
    haltAllAutoModes();
    logToConsole(`[Risk Guard] WHOLE-BALANCE STAKE BLOCKED. ${detail} Tool locked for ${rgState.lockHours} hour(s).`, 'error-msg');
    rgShowOverlay(detail);
    rgRender();
}

function rgShowOverlay(detail) {
    let ov = document.getElementById('rg-overlay');
    if (!ov) {
        ov = document.createElement('div');
        ov.id = 'rg-overlay';
        ov.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.78);padding:18px;';
        document.body.appendChild(ov);
    }
    ov.innerHTML = `<div style="max-width:360px;background:var(--bg-surface,#111);border:1px solid var(--accent-red,#f43f5e);border-radius:14px;padding:20px;text-align:center;color:var(--text-primary,#fff);">
        <div style="font-size:1.1rem;font-weight:700;color:var(--accent-red,#f43f5e);margin-bottom:8px;">Stake blocked - tool locked</div>
        <p style="font-size:.85rem;line-height:1.45;margin:0 0 8px;">${detail}</p>
        <p style="font-size:.8rem;line-height:1.45;margin:0 0 14px;color:var(--text-secondary,#aaa);">Trading is locked until <b>${new Date(rgState.lockedUntil).toLocaleString()}</b>. Staking everything is how accounts get wiped out - protect what you've built.</p>
        <button id="rg-overlay-ok" class="btn-primary" style="width:100%;">I understand</button></div>`;
    ov.style.display = 'flex';
    document.getElementById('rg-overlay-ok').onclick = () => { ov.style.display = 'none'; };
}

// Called with the raw JSON string about to be sent. Returns true if it may be sent.
function rgAllowSend(data, ws) {
    let req;
    try { req = JSON.parse(data); } catch (e) { return true; }
    if (!req || req.buy === undefined) return true;
    const verdict = rgCheckBuy(req);
    if (!verdict) {
        const stake = Number(req.price !== undefined ? req.price : req.parameters && req.parameters.amount);
        if (Number.isFinite(stake)) rgPendingStakes.push({ stake, at: Date.now() });
        return true;
    }
    if (verdict.locked) {
        logToConsole(verdict.message, 'error-msg');
    } else if (verdict.whole) {
        rgTriggerLock(verdict.message);
    } else {
        logToConsole(`[Risk Guard] Trade blocked. ${verdict.message} Auto-modes halted.`, 'error-msg');
        haltAllAutoModes();
    }
    // Answer the strategy with a normal buy error so it releases its "trade open" flag instead of waiting.
    setTimeout(() => {
        if (ws && typeof ws.onmessage === 'function') {
            ws.onmessage({ data: JSON.stringify({ msg_type: 'buy', req_id: req.req_id, error: { code: 'RiskGuard', message: verdict.message }, echo_req: req }) });
        }
    }, 0);
    return false;
}

function rgWrapSocket(ws) {
    const rawSend = ws.send.bind(ws);
    ws.send = (data) => { if (rgAllowSend(data, ws)) rawSend(data); };
}

// ----- settings UI -----
const rgEl = id => document.getElementById(id);
function rgApplySettingsFromUI() {
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const wantTrade = clamp(Math.round(parseFloat(rgEl('rg-max-trade').value) || rgState.maxTradePct), 5, RG_MAX_TRADE_CAP);
    const wantExpo = clamp(Math.round(parseFloat(rgEl('rg-max-exposure').value) || rgState.maxExposurePct), 5, RG_MAX_EXPO_CAP);
    const wantHours = Math.max(1, parseInt(rgEl('rg-lock-hours').value, 10) || rgState.lockHours);
    const prev = rgState.pending || {};
    const pending = {};
    ['maxTradePct', 'maxExposurePct', 'lockHours'].forEach(k => { if (prev[k] !== undefined) pending[k] = prev[k]; });
    const notes = [];
    // Per field: tightening is instant, loosening waits.
    const field = (key, want, looser, label) => {
        if (want === rgState[key]) { delete pending[key]; return; }
        if (looser(want, rgState[key])) { pending[key] = want; notes.push(`${label} increase to ${want} takes effect in 1 hour`); }
        else { rgState[key] = want; delete pending[key]; }
    };
    field('maxTradePct', wantTrade, (a, b) => a > b, 'Per-trade limit');
    field('maxExposurePct', wantExpo, (a, b) => a > b, 'Exposure limit');
    field('lockHours', wantHours, (a, b) => a < b, 'Shorter lock');
    rgState.pending = Object.keys(pending).length ? Object.assign(pending, { at: prev.at || Date.now() + RG_DELAY_MS }) : null;
    rgSave();
    logToConsole(`[Risk Guard] Limits saved.${notes.length ? ' ' + notes.join('; ') + '.' : ''}`, 'success-msg');
    rgRender();
}

function rgTick() {
    if (!rgState) return;
    if (rgState.pending && Date.now() >= rgState.pending.at) {
        ['maxTradePct', 'maxExposurePct', 'lockHours'].forEach(k => { if (rgState.pending[k] !== undefined) rgState[k] = rgState.pending[k]; });
        rgState.pending = null;
        rgSave();
        logToConsole('[Risk Guard] Your loosened limit is now active.', 'system-msg');
    }
    if (rgState.lockedUntil && Date.now() >= rgState.lockedUntil) {
        rgState.lockedUntil = 0; rgState.lockReason = '';
        rgSave();
        applyTradingLock('guard', false);
        logToConsole('[Risk Guard] Lock finished - trading is available again. Keep your stakes small.', 'success-msg');
    }
    rgRender();
}

function rgRender() {
    const box = rgEl('rg-status');
    if (!box || !rgState) return;
    const locked = rgLocked();
    const bal = rgBalance();
    const capital = bal === null ? null : bal + rgOpenStake();
    const fmt = v => '$' + v.toFixed(2);
    if (locked) {
        const left = Math.max(0, rgState.lockedUntil - Date.now());
        const h = Math.floor(left / 3600000), m = Math.floor(left % 3600000 / 60000), s = Math.floor(left % 60000 / 1000);
        box.style.color = 'var(--accent-red)';
        box.textContent = `LOCKED - ${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s left (until ${new Date(rgState.lockedUntil).toLocaleString()}).`;
    } else {
        box.style.color = 'var(--accent-green)';
        box.textContent = capital === null
            ? 'ACTIVE - waiting for your balance.'
            : `ACTIVE - capital ${fmt(capital)}: max single stake ${fmt(capital * rgState.maxTradePct / 100)}, max total at risk ${fmt(capital * rgState.maxExposurePct / 100)}, anything near ${fmt(capital * RG_WHOLE_PCT / 100)} locks the tool.`;
    }
    const pend = rgEl('rg-pending');
    if (pend) pend.textContent = rgState.pending ? `Pending increase takes effect at ${new Date(rgState.pending.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}.` : '';
    ['rg-max-trade', 'rg-max-exposure', 'rg-lock-hours', 'btn-rg-save'].forEach(id => { const el = rgEl(id); if (el) el.disabled = locked; });
}

(function rgInit() {
    rgLoad();
    const t = rgEl('rg-max-trade'), e = rgEl('rg-max-exposure'), h = rgEl('rg-lock-hours');
    if (t) t.value = rgState.maxTradePct;
    if (e) e.value = rgState.maxExposurePct;
    if (h) { if (![...h.options].some(o => Number(o.value) === rgState.lockHours)) h.add(new Option(`${rgState.lockHours} hours`, rgState.lockHours)); h.value = rgState.lockHours; }
    const save = rgEl('btn-rg-save');
    if (save) save.addEventListener('click', rgApplySettingsFromUI);
    if (rgLocked()) applyTradingLock('guard', true);
    setInterval(rgTick, 1000);
    rgRender();
})();

// =====================================================================================================
// MARKET SCANNER - checks every volatility index with the same smart engine and (optionally) moves the
// running bot to a market whose recent behaviour is genuinely predictable.
//   * Each market's last ~1000 ticks are replayed walk-forward (see smDecide).
//   * A market is only called PROVEN when it clears a strict bar: z >= 3, at least 20 signals, and the edge
//     present in BOTH halves of the replay. (On pure random digits that bar is cleared by a market in only
//     ~4% of full scans, so scanning 13 markets doesn't just hand you the luckiest noise.)
//   * Auto-switch only happens while a bot is running, with no trade open, no Risk Guard lock, at most once per
//     10 minutes, and only if the new market beats the current one by a clear margin.
// =====================================================================================================
const SC_REGEX = /^(R_\d+|1HZ\d+V)$/;
const SC_Z = 3.0, SC_MIN_BETS = 20, SC_SWITCH_MARGIN = 1.0, SC_COOLDOWN_MS = 10 * 60 * 1000;
var scBusy = false, scResults = [], scNextAt = 0, scCooldownUntil = 0, scLastScanAt = 0, scMode = 'EVENODD';
const scEl = id => document.getElementById(id);

function scSymbols() {
    return [...marketDropdown.options].filter(o => SC_REGEX.test(o.value)).map(o => ({ sym: o.value, name: o.textContent.trim() }));
}
async function scDigitsFor(sym) {
    const r = await hgProposal({ ticks_history: sym, count: 1000, end: 'latest', style: 'ticks' });
    if (!r || r.error || !r.history || !r.history.prices || r.history.prices.length < SM_MIN_TICKS) return null;
    const prices = r.history.prices.map(Number);
    let dec = Math.max(decimalsFromPipValue(r.pip_size) ?? 0, symbolPipDecimals[sym] || 0, learnedDecimals[sym] || 0);
    prices.forEach(p => { const sd = (String(p).split('.')[1] || '').length; if (sd > dec) dec = sd; });
    return prices.map(p => parseInt(p.toFixed(dec).slice(-1), 10));
}
function scEvaluate(digits, mode) {
    let a;
    if (mode === 'MAGIC') {
        const cfg = mrReadConfig();
        const plan = mrPlan(cfg, mrRun ? mrRun.loss : 0, 5);
        const wins = mrWinDigits(plan.side, plan.barrier);
        a = smDecide(digits.map(d => (wins.includes(d) ? 1 : 0)), wins.length / 10, false);
        a.planText = `${plan.word} ${plan.barrier}`;
    } else {
        a = smDecide(digits.map(d => (d % 2 === 0 ? 1 : 0)), 0.5, true);
    }
    const bt = a.bt;
    return {
        ready: a.ready, z: bt ? bt.z : null, bets: bt ? bt.bets : 0, hits: bt ? bt.hits : 0, exp: bt ? bt.exp : 0, consistent: !!(bt && bt.consistent),
        proven: !!(bt && bt.z >= SC_Z && bt.bets >= SC_MIN_BETS && bt.consistent), signalNow: !!a.go, why: a.ready ? '' : a.reasons[0]
    };
}

function scRender(statusText) {
    if (scEl('sc-status') && statusText !== undefined) scEl('sc-status').textContent = statusText;
    const box = scEl('sc-results');
    if (!box) return;
    if (!scResults.length) { box.innerHTML = ''; return; }
    const cur = marketDropdown.value;
    const rows = scResults.map(r => {
        const rec = r.bets ? `${r.hits}/${r.bets} (${(r.hits / r.bets * 100).toFixed(0)}% vs ${(r.exp / r.bets * 100).toFixed(0)}%)` : (r.why || 'not enough data');
        const verdict = r.proven ? 'PROVEN' : (r.ready && r.z !== null && r.z >= 1.5 ? 'weak' : 'no pattern');
        const col = r.proven ? 'var(--accent-green)' : (verdict === 'weak' ? 'var(--accent-yellow, #fbbf24)' : 'var(--text-secondary)');
        return `<tr style="${r.sym === cur ? 'background:rgba(96,165,250,.12);' : ''}"><td style="padding:4px 6px;">${r.name}${r.sym === cur ? ' &larr; now' : ''}</td><td style="padding:4px 6px;font-size:.74rem;">${rec}</td><td style="padding:4px 6px;text-align:right;">${r.z === null ? '--' : r.z.toFixed(1)}</td><td style="padding:4px 6px;color:${col};font-weight:600;">${verdict}</td></tr>`;
    }).join('');
    box.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:.78rem;"><thead><tr style="text-align:left;color:var(--text-secondary);"><th style="padding:4px 6px;">Market</th><th style="padding:4px 6px;">Replay record</th><th style="padding:4px 6px;text-align:right;">z</th><th style="padding:4px 6px;">Verdict</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function scCanSwitchNow() {
    if (!(isAutoTradingBeast || isAutoTradingMagic)) return 'no bot is running';
    if (isTradingLocked()) return 'trading is locked';
    if (beastOpen || mrOpen || rgOpenStake() > 0 || rgInFlightStake() > 0) return 'a trade is still open';
    if (Date.now() < scCooldownUntil) return 'switched recently (10 minute cool-down)';
    return '';
}
function scSwitchTo(sym, reason) {
    const opt = [...marketDropdown.options].find(o => o.value === sym);
    marketDropdown.value = sym;
    marketDropdown.dispatchEvent(new Event('change', { bubbles: true }));   // same path as picking it by hand
    scCooldownUntil = Date.now() + SC_COOLDOWN_MS;
    logToConsole(`[Market Scanner] Switched to ${opt ? opt.textContent.trim() : sym}. ${reason} The smart engine re-analyses it as its history loads.`, 'success-msg');
}
function scMaybeSwitch() {
    if (!scEl('sc-auto') || !scEl('sc-auto').checked) return;
    const best = scResults.find(r => r.proven);
    const cur = scResults.find(r => r.sym === marketDropdown.value);
    if (!best) { logToConsole('[Market Scanner] No market clears the bar right now, staying on the current one.', 'system-msg'); return; }
    if (best.sym === marketDropdown.value) { logToConsole('[Market Scanner] The current market is the best proven one, staying.', 'system-msg'); return; }
    if (cur && cur.proven && best.z < cur.z + SC_SWITCH_MARGIN) { logToConsole('[Market Scanner] The current market is also proven and the best is not clearly better, staying.', 'system-msg'); return; }
    const blocked = scCanSwitchNow();
    if (blocked) { logToConsole(`[Market Scanner] Better market found (${best.name}) but not switching: ${blocked}.`, 'system-msg'); return; }
    scSwitchTo(best.sym, `Its replay record is ${best.hits}/${best.bets} (z ${best.z.toFixed(1)}), the strongest proven pattern.`);
}

async function scScan(auto) {
    if (scBusy) return;
    if (!pkWsOpen()) { logToConsole('[Market Scanner] Connect the stream first.', 'error-msg'); scRender('Offline - connect the stream.'); return; }
    const list = scSymbols();
    if (!list.length) { logToConsole('[Market Scanner] No volatility indices found in the market list yet.', 'error-msg'); return; }
    scBusy = true;
    scMode = (scEl('sc-mode') && scEl('sc-mode').value) || 'EVENODD';
    const results = [];
    for (let i = 0; i < list.length; i++) {
        scRender(`Scanning ${i + 1}/${list.length}: ${list[i].name}...`);
        let ev = { ready: false, z: null, bets: 0, hits: 0, exp: 0, consistent: false, proven: false, why: 'history unavailable' };
        try { const digits = await scDigitsFor(list[i].sym); if (digits) ev = scEvaluate(digits, scMode); } catch (e) { /* keep the placeholder row */ }
        results.push(Object.assign({ sym: list[i].sym, name: list[i].name }, ev));
        await new Promise(r => setTimeout(r, 120));
    }
    results.sort((a, b) => (Number(b.proven) - Number(a.proven)) || ((b.z === null ? -99 : b.z) - (a.z === null ? -99 : a.z)));
    scResults = results;
    scLastScanAt = Date.now();
    const mins = Math.max(2, parseInt(scEl('sc-interval') && scEl('sc-interval').value, 10) || 5);
    scNextAt = Date.now() + mins * 60000;
    scBusy = false;
    const proven = results.filter(r => r.proven).length;
    scRender(`Last scan ${new Date(scLastScanAt).toLocaleTimeString()} - ${proven ? `${proven} market${proven > 1 ? 's' : ''} PROVEN` : 'no market clears the bar'}. Next automatic scan in ${mins} min.`);
    logToConsole(`[Market Scanner] Scanned ${results.length} markets for ${scMode === 'MAGIC' ? 'Magic Recovery' : 'Even/Odd'}: ${proven ? results.filter(r => r.proven).map(r => `${r.name} z ${r.z.toFixed(1)}`).join(', ') : 'none proven'}.`, 'system-msg');
    if (auto) scMaybeSwitch();
}

if (scEl('btn-sc-scan')) scEl('btn-sc-scan').addEventListener('click', pkSafe('Market Scanner', () => scScan(false)));
if (scEl('btn-sc-switch')) scEl('btn-sc-switch').addEventListener('click', pkSafe('Market Scanner', () => {
    const best = scResults.find(r => r.proven);
    if (!best) { logToConsole('[Market Scanner] No proven market to switch to - run a scan first.', 'error-msg'); return; }
    if (best.sym === marketDropdown.value) { logToConsole('[Market Scanner] You are already on the best proven market.', 'system-msg'); return; }
    scSwitchTo(best.sym, `Manual switch - replay record ${best.hits}/${best.bets} (z ${best.z.toFixed(1)}).`);
}));
var scWasRunning = false;
setInterval(() => {
    const running = isAutoTradingBeast || isAutoTradingMagic;
    if (running && !scWasRunning) scNextAt = 0;          // a bot just started: take a fresh look right away
    scWasRunning = running;
    if (scEl('sc-auto') && scEl('sc-auto').checked && running && !scBusy && Date.now() >= scNextAt) scScan(true);
}, 3000);
if (scEl('sc-auto')) scEl('sc-auto').addEventListener('change', () => { if (scEl('sc-auto').checked) scNextAt = 0; });

// =====================================================================================================
// BULK OVER/UNDER - SMART TRIGGER ("single digit" vs "two-digit sequence", decided by the data)
// For every possible trigger - each single digit (10), each ordered two-digit sequence (100), and "fire on
// any tick" as the baseline - it looks at what the exit digit actually was every time that trigger occurred
// in up to 5000 recent ticks, and scores the Over/Under pair with the REAL payouts Deriv quotes right now.
// A trigger is only adopted if it clears a train/test check: strong on the older 60% of the history AND still
// positive on the newer 40% it has never seen. If nothing clears it, the bot does not fire. No guessing.
// =====================================================================================================
const OU_SM = { HIST: 5000, MIN_TICKS: 1500, Z_TRAIN: 3.5, Z_TEST: 2.5, MIN_TRAIN: 30, MIN_TEST: 15, MIN_TOTAL: 50, QUOTE_TTL: 60000 };
var ouSmart = { symbol: null, digits: [], loading: false, pending: [], quotes: null, quoteKey: '', quoteAt: 0, quoting: false, result: null, resultKey: '', lastLogAt: 0, waitTicks: 0, waitSince: 0 };
const ouSmartCheckbox = document.getElementById('ou-smart-on');

function ouSmartLabel(c) { return c.type === 'any' ? 'every tick (no pattern)' : (c.type === 'single' ? `single digit ${c.d}` : `sequence ${c.a} \u2192 ${c.b}`); }

// Pure decision function (no network / DOM) so it can be tested directly.
function ouSmartDecide(digits, o, u, dur, ratioO, ratioU) {
    const res = { ready: false, go: false, n: digits.length, reasons: [] };
    const N = digits.length;
    if (N < OU_SM.MIN_TICKS) { res.reasons.push(`collecting history (${N}/${OU_SM.MIN_TICKS} ticks)`); return res; }
    res.ready = true;
    const R = new Float64Array(10);
    for (let x = 0; x < 10; x++) R[x] = ((x > o ? ratioO - 1 : -1) + (x < u ? ratioU - 1 : -1)) / 2;   // return per unit of total stake
    const split = Math.floor(N * 0.6), C = 111;
    const cnt = new Int32Array(C * 2 * 10);
    const add = (c, sp, x) => { cnt[(c * 2 + sp) * 10 + x]++; };
    for (let i = 1; i + dur < N; i++) {
        const x = digits[i + dur], sp = i < split ? 0 : 1;
        add(digits[i], sp, x);                                  // single digit trigger
        add(10 + digits[i - 1] * 10 + digits[i], sp, x);        // two-digit sequence trigger
        add(110, sp, x);                                        // baseline: any tick
    }
    const stat = (c, sp) => {
        let n = 0, s = 0, s2 = 0;
        for (let x = 0; x < 10; x++) { const k = cnt[(c * 2 + sp) * 10 + x]; n += k; s += k * R[x]; s2 += k * R[x] * R[x]; }
        if (!n) return { n: 0, mean: 0, z: 0 };
        const mean = s / n, v = Math.max(0.0036, s2 / n - mean * mean);      // variance floor: a handful of lucky events can't produce an absurd z
        return { n, mean, z: mean / Math.sqrt(v / n) };
    };
    const info = c => c === 110 ? { type: 'any' } : c < 10 ? { type: 'single', d: c } : { type: 'double', a: Math.floor((c - 10) / 10), b: (c - 10) % 10 };
    const rows = [];
    for (let c = 0; c < C; c++) rows.push({ c, tr: stat(c, 0), te: stat(c, 1) });
    res.baseline = rows[110];
    {   // best single digit across all history, proven or not (only used if you switch the unproven fallback on)
        let best = null;
        for (let d = 0; d < 10; d++) {
            const a = rows[d].tr, b = rows[d].te, n = a.n + b.n;
            if (n < 30) continue;
            const mean = (a.mean * a.n + b.mean * b.n) / n;
            if (!best || mean > best.mean) best = { d, n, mean };
        }
        res.fallback = best;
    }
    // best candidate on the OLDER data only, then judged on the newer data it has never seen
    const eligible = rows.filter(r => r.c !== 110 && r.tr.n >= OU_SM.MIN_TRAIN && r.tr.mean > 0 && r.tr.z >= OU_SM.Z_TRAIN).sort((a, b) => b.tr.z - a.tr.z);
    res.closest = rows.filter(r => r.c !== 110 && r.tr.n >= OU_SM.MIN_TRAIN).sort((a, b) => b.tr.z - a.tr.z)[0] || null;
    if (res.closest) res.closest = Object.assign({}, res.closest, info(res.closest.c));
    for (const r of eligible) {
        if (r.te.n >= OU_SM.MIN_TEST && r.te.mean > 0 && r.te.z >= OU_SM.Z_TEST && r.tr.n + r.te.n >= OU_SM.MIN_TOTAL) {
            res.go = true; res.trigger = Object.assign({}, r, info(r.c)); break;
        }
    }
    const b = res.baseline, all = { n: b.tr.n + b.te.n, mean: (b.tr.mean * b.tr.n + b.te.mean * b.te.n) / Math.max(1, b.tr.n + b.te.n) };
    res.baseMean = all.mean;
    if (res.go) {
        const t = res.trigger;
        res.reasons.push(`${ouSmartLabel(t)}: older data ${t.tr.n} events, ${(t.tr.mean * 100).toFixed(1)}% per round (z ${t.tr.z.toFixed(1)}); newer unseen data ${t.te.n} events, ${(t.te.mean * 100).toFixed(1)}% (z ${t.te.z.toFixed(1)})`);
    } else if (res.closest) {
        const cl = res.closest;
        res.reasons.push(`no trigger has a proven edge. Closest: ${ouSmartLabel(cl)} (${cl.tr.n} events, ${(cl.tr.mean * 100).toFixed(1)}% per round, z ${cl.tr.z.toFixed(1)}, needs ${OU_SM.Z_TRAIN} then to hold on newer data)`);
    } else res.reasons.push('no trigger has enough events yet');
    res.reasons.push(`firing on every tick would average ${(all.mean * 100).toFixed(1)}% per round over ${all.n} ticks`);
    return res;
}

async function ouSmartLoadHistory() {
    const sym = marketDropdown.value;
    if (ouSmart.loading) return;
    ouSmart.loading = true;
    try {
        const r = await hgProposal({ ticks_history: sym, count: OU_SM.HIST, end: 'latest', style: 'ticks' });
        if (marketDropdown.value !== sym) return;                    // the market changed while loading
        if (!r.history || !r.history.prices || r.history.prices.length < 200) { logToConsole("[Bulk OU] Smart trigger could not load tick history.", "error-msg"); return; }
        ouSmart.digits = hgDigitsOf(r.history.prices.map(Number)).concat(ouSmart.pending);
        ouSmart.pending = []; ouSmart.symbol = sym; ouSmart.result = null;
        if (ouSmart.digits.length > OU_SM.HIST) ouSmart.digits = ouSmart.digits.slice(-OU_SM.HIST);
    } catch (e) { /* retried on the next tick */ }
    finally { ouSmart.loading = false; }
}
async function ouSmartLoadQuotes() {
    const o = parseInt(predOverInput.value, 10), u = parseInt(predUnderInput.value, 10), dur = parseInt(tradeDurationOU.value, 10), stake = parseFloat(tradeStakeOU.value);
    const key = [marketDropdown.value, o, u, dur, stake].join('|');
    if (ouSmart.quoting || (ouSmart.quoteKey === key && Date.now() - ouSmart.quoteAt < OU_SM.QUOTE_TTL)) return;
    ouSmart.quoting = true;
    try {
        const [qo, qu] = await Promise.all([hgQuoteDigit('DIGITOVER', o, dur, stake), hgQuoteDigit('DIGITUNDER', u, dur, stake)]);
        if (qo.error || qu.error) { ouSmart.quotes = null; return; }
        ouSmart.quotes = { o, u, dur, stake, ratioO: qo.payout / stake, ratioU: qu.payout / stake };
        ouSmart.quoteKey = key; ouSmart.quoteAt = Date.now(); ouSmart.result = null;
    } catch (e) { ouSmart.quotes = null; }
    finally { ouSmart.quoting = false; }
}
function ouSmartOnTick(digit) {
    if (!Number.isInteger(digit)) return;
    const sym = marketDropdown.value;
    if (ouSmart.symbol !== sym) {                                    // new market: start over with its own history
        ouSmart.symbol = null; ouSmart.digits = []; ouSmart.result = null; ouSmart.quotes = null; ouSmart.pending = [digit];
        if (ouSmartActive()) ouSmartLoadHistory();
        return;
    }
    if (ouSmart.loading) { ouSmart.pending.push(digit); return; }
    ouSmart.digits.push(digit);
    if (ouSmart.digits.length > OU_SM.HIST) ouSmart.digits.shift();
    ouSmart.result = null;
}
const ouSmartActive = () => !!(ouSmartCheckbox && ouSmartCheckbox.checked);

// Evaluate with the latest data and real quotes. Returns the result (cached per tick).
function ouSmartEvaluate() {
    if (!ouSmart.symbol && !ouSmart.loading && ouSmartActive()) ouSmartLoadHistory();
    if (ouSmartActive()) ouSmartLoadQuotes();
    const q = ouSmart.quotes;
    if (!q) return { ready: false, go: false, reasons: [ouSmart.quoting ? 'reading the real payout quotes...' : 'waiting for real payout quotes'] };
    if (ouSmart.result) return ouSmart.result;
    const res = ouSmartDecide(ouSmart.digits, q.o, q.u, q.dur, q.ratioO, q.ratioU);
    res.ratioO = q.ratioO; res.ratioU = q.ratioU;
    ouSmart.result = res;
    return res;
}
// Called on every tick while Auto Bulk Mode runs with Smart on: should the batch fire now?
function ouSmartShouldFire(lastDigit) {
    const res = ouSmartEvaluate();
    if (!ouSmart.waitSince) ouSmart.waitSince = Date.now();
    ouSmart.waitTicks++;
    const t = res.trigger, ds = ouSmart.digits, n = ds.length;
    if (res.go) {
        let hit = false;
        if (t.type === 'single') hit = lastDigit === t.d;
        else if (t.type === 'double') hit = n >= 2 && ds[n - 2] === t.a && ds[n - 1] === t.b;
        if (hit) { ouSmart.waitTicks = 0; ouSmart.waitSince = 0; return { label: ouSmartLabel(t), res, proven: true }; }
        return null;
    }
    // Opt-in fallback: nothing is proven, but you asked it to keep trading. Clearly labelled UNPROVEN.
    const fb = document.getElementById('ou-smart-fallback');
    const after = Math.max(1, parseInt((document.getElementById('ou-smart-wait') || {}).value, 10) || 60);
    if (fb && fb.checked && res.ready && res.fallback && ouSmart.waitTicks >= after && lastDigit === res.fallback.d) {
        ouSmart.waitTicks = 0; ouSmart.waitSince = 0;
        return { label: `UNPROVEN best single digit ${res.fallback.d}`, res, proven: false };
    }
    return null;
}
function ouSmartRender() {
    const box = document.getElementById('ou-smart-panel');
    if (!box) return;
    box.style.display = ouSmartActive() ? 'block' : 'none';
    if (!ouSmartActive()) return;
    const res = ouSmartEvaluate();
    const v = document.getElementById('ou-smart-verdict'), d = document.getElementById('ou-smart-detail');
    if (!res.ready) {
        const have = ouSmart.digits.length;
        v.textContent = `WAIT - ${res.reasons[0]}`; v.className = 'system-msg';
        d.textContent = ouSmart.loading ? 'Loading up to 5000 ticks of history...' : (have ? `${have} ticks loaded.` : 'No history loaded yet.');
        return;
    }
    if (res.go) { v.textContent = `TRIGGER CHOSEN: ${ouSmartLabel(res.trigger)}`; v.className = 'success-msg'; }
    else { v.textContent = 'WAIT - no trigger has a proven edge'; v.className = 'system-msg'; }
    const bits = res.reasons.slice();
    bits.push(`payouts: Over ${res.ratioO.toFixed(2)}x, Under ${res.ratioU.toFixed(2)}x`);
    if (isAutoTradingOU && ouSmart.waitSince) bits.push(`waiting ${ouSmart.waitTicks} ticks (${Math.round((Date.now() - ouSmart.waitSince) / 60000)} min) since the last trade or start`);
    const fb = document.getElementById('ou-smart-fallback');
    if (fb && fb.checked && !res.go && res.fallback) {
        const after = Math.max(1, parseInt((document.getElementById('ou-smart-wait') || {}).value, 10) || 60);
        bits.push(`fallback on: after ${after} ticks it will trade single digit ${res.fallback.d} (UNPROVEN; at today's payouts a random trigger averages ${(res.baseMean * 100).toFixed(1)}% per round)`);
    }
    d.textContent = bits.join(' | ');
}
if (ouSmartCheckbox) ouSmartCheckbox.addEventListener('change', () => { ouSmart.result = null; if (ouSmartCheckbox.checked) { ouSmartLoadHistory(); ouSmartLoadQuotes(); } ouSmartRender(); });
setInterval(ouSmartRender, 1000);

// =====================================================================================================
// BULK OVER/UNDER - FULL AUTO DECISION (same engine idea as the Even/Odd Martingale "Smart analysis")
// No settings to tune. For each leg it reads the digits as a state machine: "what is the current run of
// winning / non-winning digits, and what has THIS market usually done at the exit tick from that state?"
//   1. It replays the last ~300 ticks as if live (using only data available at each moment) for several
//      look-back windows (100 / 200 / 400 / 800) and keeps the window that has been working best.
//   2. That record has to be statistically convincing (z >= 1.5, at least 12 signals).
//   3. It fires only if the CURRENT state also shows a convincing lean in that window.
// Each leg is judged on its own, and the whole Over + Under pair is fired when either leg shows a dependable lean.
// It looks `duration` ticks ahead, because that is the tick your contract is settled on. It keeps running
// after every batch until your take-profit / stop-loss, the session target, or you stop it.
// Honest note: on synthetic indices the digits are random, so a lean it finds is often noise. The panel
// shows the replay numbers and, when quotes are loaded, what the legs are expected to return.
// =====================================================================================================
const ouAutoCheckbox = document.getElementById('ou-auto-on');
var ouAuto = { tick: 0, key: '', res: null, waits: 0, batches: 0 };
const ouAutoActive = () => !!(ouAutoCheckbox && ouAutoCheckbox.checked);
const OUA_MAXN = 1500;                                   // newest ticks used (the longest look-back window is 800)

// Counts how often the outcome came true `dur` ticks after each state. An observation only counts once its
// outcome tick has actually arrived, so nothing from the future leaks into a decision.
function ouaTable(bits, dur) {
    const N = bits.length, st = new Int8Array(N);
    let L = 0, prev = -1;
    for (let i = 0; i < N; i++) { L = bits[i] === prev ? L + 1 : 1; prev = bits[i]; st[i] = bits[i] * 8 + Math.min(L, 8) - 1; }
    const cN = [], cK = [];
    for (let s = 0; s < 16; s++) { cN.push(new Int32Array(N + 1)); cK.push(new Int32Array(N + 1)); }
    for (let m = 0; m < N; m++) {
        for (let s = 0; s < 16; s++) { cN[s][m + 1] = cN[s][m]; cK[s][m + 1] = cK[s][m]; }
        if (m - dur >= 0) { const s = st[m - dur]; cN[s][m + 1]++; if (bits[m] === 1) cK[s][m + 1]++; }
    }
    return { N, st, cN, cK };
}
function ouaEstimate(T, t, w, base) {
    const s = T.st[t], hi = t + 1, a = Math.max(0, hi - w);
    const n = T.cN[s][hi] - T.cN[s][a], k = T.cK[s][hi] - T.cK[s][a];
    const rate = n ? k / n : base;
    return { s, n, k, rate, p: (k + 4 * base) / (n + 4), z: n ? (rate - base) / Math.sqrt(Math.max(1e-9, base * (1 - base)) / n) : 0 };
}
// bits: 1 = this leg wins on that tick. base: its normal chance. Returns go/wait with the numbers behind it.
function ouaDecideEvent(bits, base, dur) {
    const res = { ready: false, go: false, n: bits.length, base, reason: '' };
    if (bits.length < SM_MIN_TICKS + dur) { res.reason = `collecting data (${bits.length}/${SM_MIN_TICKS + dur} ticks)`; return res; }
    res.ready = true;
    const T = ouaTable(bits, dur), N = T.N, last = N - 1;
    const tEnd = N - 1 - dur, tStart = Math.max(60, tEnd - SM_BACKTEST), tMid = Math.floor((tStart + tEnd) / 2);
    let best = null;
    for (const w of SM_WINDOWS) {
        let bets = 0, hits = 0, exp = 0, vr = 0;
        for (let t = tStart; t <= tEnd; t++) {
            if (smBet(ouaEstimate(T, t, w, base), false, base) === null) continue;
            bets++; exp += base; vr += base * (1 - base);
            if (bits[t + dur] === 1) hits++;
        }
        const z = vr > 0 ? (hits - exp) / Math.sqrt(vr) : 0;
        if (bets >= SM_MIN_BETS && (!best || z > best.z)) best = { w, bets, hits, z, rate: hits / bets, exp };
    }
    let run = 0; for (let i = last; i >= 0 && bits[i] === bits[last]; i--) run++;
    res.cur = { v: bits[last], L: run };
    if (!best) { res.reason = `no look-back window has produced enough signals in the last ${Math.min(SM_BACKTEST, N)} ticks`; return res; }
    res.bt = best;
    const pc = v => (v * 100).toFixed(0) + '%';
    const btText = `replay of the last ${Math.min(SM_BACKTEST, N)} ticks (window ${best.w}): ${best.hits}/${best.bets} right (${pc(best.rate)} vs ${pc(best.exp / best.bets)} normal, z ${best.z >= 0 ? '+' : ''}${best.z.toFixed(1)})`;
    if (best.z < SM_Z_BT) { res.reason = `no dependable pattern lately (${best.hits}/${best.bets} right, z ${best.z.toFixed(1)}, needs +${SM_Z_BT})`; return res; }
    res.dependable = true;
    res.triggers = [];   // every state (win/no-win + run length) in which the engine would trade right now
    for (let st2 = 0; st2 < 16; st2++) {
        const hi = last + 1, a0 = Math.max(0, hi - best.w);
        const n = T.cN[st2][hi] - T.cN[st2][a0], k = T.cK[st2][hi] - T.cK[st2][a0];
        const rate = n ? k / n : base;
        const e2 = { s: st2, n, k, rate, p: (k + 4 * base) / (n + 4), z: n ? (rate - base) / Math.sqrt(Math.max(1e-9, base * (1 - base)) / n) : 0 };
        if (smBet(e2, false, base) !== null) res.triggers.push({ v: Math.floor(st2 / 8), L: (st2 % 8) + 1, est: e2 });
    }
    const est = ouaEstimate(T, last, best.w, base);
    res.est = est;
    if (smBet(est, false, base) === null) { res.reason = `pattern is working lately but this moment gives no clear lean (${est.k}/${est.n} from this state)`; return res; }
    res.go = true;
    res.reason = `${res.cur.L} ${res.cur.v ? 'winning' : 'non-winning'} digit${res.cur.L > 1 ? 's' : ''} in a row; from this state the exit tick was a win ${est.k}/${est.n} times (${pc(est.rate)} vs ${pc(base)} normal). ${btText}`;
    return res;
}

// Pure decision (no DOM, no network) so it can be tested directly. q = real payouts, or null.
function ouAutoDecide(digits, o, u, dur, q) {
    const ds = digits.length > OUA_MAXN ? digits.slice(-OUA_MAXN) : digits;
    const eo = ouaDecideEvent(ds.map(d => d > o ? 1 : 0), (9 - o) / 10, dur);
    const eu = ouaDecideEvent(ds.map(d => d < u ? 1 : 0), u / 10, dur);
    const res = { ready: eo.ready || eu.ready, go: eo.go || eu.go, eo, eu, o, u, dur, n: ds.length };
    res.legs = res.go ? 'both' : null;                    // always the full pair
    res.lean = eo.go && eu.go ? 'both legs' : eo.go ? `Over ${o}` : eu.go ? `Under ${u}` : null;
    if (q) {                                             // pair return per $1 staked on each leg; a leg with no lean counts at its normal chance
        const evOf = (e, ratio) => { const p = e.est ? e.est.p : e.base; return p * ratio - (1 - p); };
        res.ev = (evOf(eo, q.ratioO) + evOf(eu, q.ratioU)) / 2;
    }
    res.verdictText = res.go
        ? `GO - fire the pair: Over ${o} + Under ${u} (${res.lean} shows a lean${res.ev != null ? `; the pair is expected to return ${(res.ev * 100).toFixed(1)}% per round at today's payouts` : ''})`
        : `WAIT - ${!res.ready ? eo.reason : 'neither leg has a dependable lean right now'}`;
    return res;
}

// Plain-English plan: which digits, in which streak, make Full auto trade. Empty string = no dependable pattern.
function ouAutoPlanText(res) {
    if (!res || !res.eo) return '';
    const ord = n => n >= 8 ? '8th (or later)' : ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'][n - 1];
    const leg = (name, e, winTxt, loseTxt) => {
        if (!e || !e.dependable || !e.triggers || !e.triggers.length) return null;
        const parts = e.triggers.map(t => `the ${ord(t.L)} ${t.v ? winTxt : loseTxt} digit in a row (${Math.round(t.est.rate * 100)}% win, seen ${t.est.n}x)`);
        return `${name}: ${parts.join(' or ')}`;
    };
    const bits = [leg(`Over ${res.o}`, res.eo, `winning (above ${res.o})`, `non-winning (${res.o} or below)`),
                  leg(`Under ${res.u}`, res.eu, `winning (below ${res.u})`, `non-winning (${res.u} or above)`)].filter(Boolean);
    return bits.length ? `Dependable pattern found - will trade the pair when it sees: ${bits.join(' | ')}` : '';
}

function ouAutoEvaluate() {
    if (!ouSmart.symbol && !ouSmart.loading) ouSmartLoadHistory();
    ouSmartLoadQuotes();
    const o = parseInt(predOverInput.value, 10), u = parseInt(predUnderInput.value, 10), dur = Math.max(1, parseInt(tradeDurationOU.value, 10) || 1);
    if (!Number.isInteger(o) || !Number.isInteger(u)) return { ready: false, go: false, verdictText: 'WAIT - enter your Over and Under digits' };
    const key = [ouAuto.tick, o, u, dur, ouSmart.digits.length, !!ouSmart.quotes].join('|');
    if (ouAuto.key === key && ouAuto.res) return ouAuto.res;
    const q = ouSmart.quotes && ouSmart.quotes.o === o && ouSmart.quotes.u === u ? ouSmart.quotes : null;
    const res = ouAutoDecide(ouSmart.digits, o, u, dur, q);
    ouAuto.key = key; ouAuto.res = res;
    return res;
}
var ouAutoCooldownUntil = 0;   // when the batch that just fired has settled and the next entry is allowed
function ouAutoOnTick() { ouAuto.tick++; if (ouAutoActive()) ouAutoRender(); }
function ouAutoStart() {
    ouAuto.waits = 0; ouAuto.batches = 0; ouAuto.key = ''; ouAuto.res = null;
    ouSmartLoadHistory(); ouSmartLoadQuotes();
    const tp = parseFloat((document.getElementById('tp-target') || {}).value) || 0, sl = parseFloat((document.getElementById('sl-target') || {}).value) || 0;
    logToConsole(`Bulk Auto-Mode Started (Full auto decision). It checks every tick and fires ${maxTradesOUInput.value} Over/Under pair(s) when a leg shows a dependable lean, then keeps going.${tp || sl ? '' : ' No take-profit or stop-loss is set, so it will keep going until you stop it.'}`, "success-msg");
}
// Called on every tick while Auto Bulk Mode runs with Full auto on.
function ouAutoShouldFire() {
    const res = ouAutoEvaluate();
    if (res.go) { ouAuto.waits = 0; ouAuto.batches++; return { legs: res.legs, res }; }
    ouAuto.waits++;
    if (ouAuto.waits === 1 || ouAuto.waits % 30 === 0) logToConsole(`[Bulk OU] Full auto: ${res.verdictText}`, "system-msg");
    return null;
}
function ouAutoLogText(f) {
    const r = f.res;
    const why = [r.eo.go ? `Over ${r.o}: ${r.eo.reason}` : null, r.eu.go ? `Under ${r.u}: ${r.eu.reason}` : null].filter(Boolean).join(' | ');
    return `[Bulk Auto Triggered] Full auto decision #${ouAuto.batches}: firing the full pair (Over ${r.o} + Under ${r.u}) because ${r.lean} shows a lean. ${why}${r.ev != null ? `. Pair expected ${(r.ev * 100).toFixed(1)}% per round at today's payouts` : ''}. Firing on this tick...`;
}

function ouAutoRender() {
    const box = document.getElementById('ou-auto-panel');
    if (!box) return;
    box.style.display = ouAutoActive() ? 'flex' : 'none';
    if (!ouAutoActive()) return;
    const res = ouAutoEvaluate();
    const v = document.getElementById('ou-auto-verdict'), d = document.getElementById('ou-auto-detail');
    // Live watcher (same panel the single-digit / pattern triggers use): newest digits + last match
    if (ouPatternStatus && isAutoTradingOU) {
        ouPatternStatus.style.display = 'flex';
        if (ouPatternDigitHistoryDisplay) ouPatternDigitHistoryDisplay.textContent = ouSmart.digits.slice(-12).join(' ') || '--';
    }
    const cool = isAutoTradingOU ? ouAutoCooldownUntil - Date.now() : 0;
    let verdict = res.verdictText, cls = res.go ? 'success-msg' : 'system-msg';
    if (isAutoTradingOU && cool > 0) {
        verdict = `${res.go ? 'ENTRY FOUND - holding' : 'HOLDING'}: the last batch is still settling, next entry in ${Math.ceil(cool / 1000)}s`;
        cls = 'system-msg';
    } else if (isAutoTradingOU && res.go) {
        verdict = res.verdictText + ' - firing on this tick';
    } else if (!isAutoTradingOU) {
        verdict = res.verdictText + ' (not armed - press Start Auto Bulk Mode)';
    }
    v.textContent = verdict; v.className = cls;
    if (!res.eo) { d.textContent = ouSmart.loading ? 'Loading up to 5000 ticks of history...' : ''; return; }
    const plan = ouAutoPlanText(res);
    if (plan !== ouAuto.planText && Date.now() - (ouAuto.planLoggedAt || 0) > 15000) {
        ouAuto.planText = plan; ouAuto.planLoggedAt = Date.now();
        logToConsole(plan ? `[Full auto] ${plan}.` : `[Full auto] No dependable pattern right now - it will not trade until one shows up.`, plan ? 'success-msg' : 'system-msg');
    }
    const now = (name, e) => e.cur ? `${name} now: ${e.cur.L} ${e.cur.v ? 'winning' : 'non-winning'} digit${e.cur.L > 1 ? 's' : ''} in a row` : null;
    const line = (name, e) => `${name}: ${e.go ? 'LEAN - ' : 'no lean - '}${e.reason}`;
    const bits = [plan || 'No dependable pattern yet - it will not trade until one shows up',
                  [now(`Over ${res.o}`, res.eo), now(`Under ${res.u}`, res.eu)].filter(Boolean).join(' | '),
                  line(`Over ${res.o}`, res.eo), line(`Under ${res.u}`, res.eu)].filter(Boolean);
    if (ouSmart.quotes) bits.push(`payouts: Over ${ouSmart.quotes.ratioO.toFixed(2)}x, Under ${ouSmart.quotes.ratioU.toFixed(2)}x`);
    if (isAutoTradingOU) bits.push(`${ouAuto.batches} batch${ouAuto.batches === 1 ? '' : 'es'} fired this run`);
    d.textContent = bits.join(' | ');
}
// one engine at a time: Full auto replaces the other trigger options
if (ouAutoCheckbox) ouAutoCheckbox.addEventListener('change', () => {
    if (ouAutoCheckbox.checked) {
        if (singleTriggerOUCheckbox) singleTriggerOUCheckbox.checked = false;
        if (patternTriggerOUCheckbox) patternTriggerOUCheckbox.checked = false;
        ouAuto.key = ''; ouSmartLoadHistory(); ouSmartLoadQuotes();
    }
    ouAutoRender();
});
[singleTriggerOUCheckbox, patternTriggerOUCheckbox].forEach(cb => { if (cb) cb.addEventListener('change', () => { if (cb.checked && ouAutoCheckbox) { ouAutoCheckbox.checked = false; ouAutoRender(); } }); });
setInterval(ouAutoRender, 1000);


// =====================================================================================================
// HEDGE AUTO-DECISION - decides by itself whether, when and what to hedge. No guessing:
//   1. Every strategy in scope is quoted live (real offsets and payouts from Deriv for the real stake).
//   2. The exact pair is replayed over ~3000 recent ticks: every window's real result, priced with those quotes.
//   3. The decision rule is then tested WALK-FORWARD: at each past moment it may only use windows that had
//      already finished by then, exactly as it would live. Its realised record must be positive, statistically
//      convincing (z >= 2), and positive in BOTH halves of the replay.
//   4. Only if the rule passes AND the current moment qualifies under it does the bot trade.
// Two rules are tried: "always" (the setup itself is mispriced in your favour) and "by volatility state"
// (it pays only when recent volatility is calm / normal / hot). If nothing passes, it waits. It never trades
// on a hunch, and on fair random markets it will usually find nothing, which is the honest answer.
// =====================================================================================================
const HX = { HIST: 3000, Z_ENTER: 2.0, Z_REAL: 2.0, MIN_BETS: 15, MIN_WINDOWS: 800, KEYS_ALL: ['touch', 'notouch', 'endsbetween', 'stays', 'updown', 'hilotick', 'asian', 'reset', 'vanilla'] };
var hx = { on: false, scanning: false, phase: 'off', cands: [], approved: null, lastScanAt: 0, runs: 0, net: 0, wins: 0, watch: null, longStd: null, msg: '', lastWaitLog: 0 };
const hxEl = id => document.getElementById(id);

function hxStateOf(ratio) { return ratio < 0.85 ? 0 : (ratio > 1.2 ? 2 : 1); }
const HX_STATE_NAME = ['calm', 'normal', 'hot'];

async function hxQuote(key) {
    const strat = HG_STRATS[key], sym = marketDropdown.value;
    const minPct = hxPct(key, strat);
    const shown = (liveTickValue.textContent.split('.')[1] || '').length;
    const dec = Math.max(getSymbolDecimals(sym), shown);
    hgSeenErrs.clear();
    const limits = await hgLoadLimits(sym);
    const baseList = key === 'vanilla' ? [hgVanillaDur()] : (strat.durations || HG_DURATIONS);
    let tryList = baseList;
    if (limits) {
        if (key === 'vanilla' && !limits.some(e => e.contract_type === 'VANILLALONGCALL')) return { error: { message: 'Vanilla options are not listed for this market' } };
        const f = baseList.filter(d => hgDurAllowed(limits, strat.a.type, d) && hgDurAllowed(limits, strat.b.type, d));
        if (f.length) tryList = f;
    }
    const saveDur = hgDur;
    let a, b, used = null;
    try {
        for (const dur of tryList) {
            hgDur = dur;
            const start = hgStartOffset();
            [a, b] = await Promise.all([hgFindLeg(strat.a, minPct, start, dec), hgFindLeg(strat.b, minPct, start, dec)]);
            if (!a.error && !b.error) { used = dur; break; }
        }
    } finally { hgDur = saveDur; }
    if (!used) return { error: (a && a.error) || (b && b.error) || { message: 'no quote' } };
    return { strat: key, a, b, dec, dur: used, time: Date.now(), minPct };
}

// Real result of every historical window, priced with the live quotes, plus the volatility state at each start.
function hxWindows(key, q, hist) {
    const prices = hist.prices, interval = hgTickSecs(hist.times) || 2, n = hgDurTicks(q.dur, interval), st = HG_STRATS[key];
    const M = prices.length - n;
    if (M < HX.MIN_WINDOWS) return { error: `only ${Math.max(0, M)} usable windows (need ${HX.MIN_WINDOWS}); this duration is too long to test on the history available` };
    const stake = q.a.q.ask_price + q.b.q.ask_price;
    const pi = new Float64Array(M), vs = new Int8Array(M);
    const d2 = new Float64Array(prices.length);
    for (let i = 1; i < prices.length; i++) { const d = prices[i] - prices[i - 1]; d2[i] = d2[i - 1] + d * d; }
    const needTicks = /^TICK/.test(st.a.type) || /^TICK/.test(st.b.type);
    const isVan = key === 'vanilla';
    const strikeOff = isVan ? (parseFloat(hgVanillaStrike()) || 0) : 0;
    const o = { legA: st.a, legB: st.b, offA: q.a.off, offB: q.b.off };
    for (let i = 0; i < M; i++) {
        if (isVan) {
            const K = prices[i] + strikeOff, x = prices[i + n];
            pi[i] = (q.a.npc * Math.max(0, x - K) + q.b.npc * Math.max(0, K - x) - stake) / stake;
        } else {
            let mx = -Infinity, mn = Infinity, up = true, dn = true, prev = prices[i], sum = 0;
            for (let k = 1; k <= n; k++) {
                const p = prices[i + k];
                if (p > mx) mx = p; if (p < mn) mn = p;
                if (!(p > prev)) up = false; if (!(p < prev)) dn = false;
                prev = p; sum += p;
            }
            const w = { p0: prices[i], mx, mn, exit: prices[i + n], up, dn, avg: sum / n, mid: prices[i + Math.floor(n / 2)], ticks: needTicks ? prices.slice(i, i + 5) : null };
            const wa = hgLegWins(o.legA, o.offA, w), wb = hgLegWins(o.legB, o.offB, w);
            pi[i] = ((wa ? q.a.q.payout : 0) + (wb ? q.b.q.payout : 0) - stake) / stake;
        }
        if (i >= 60) { const recent = Math.sqrt((d2[i] - d2[i - 20]) / 20), long = Math.sqrt(d2[i] / i) || 1; vs[i] = hxStateOf(recent / long); } else vs[i] = 1;
    }
    const diffs = hgDiffs(prices);
    return { pi, vs, n, interval, M, stake, longStd: hgStd(diffs) };
}

// Pure walk-forward decision (testable on its own).
function hxDecide(pi, vs, n, stateNow) {
    const M = pi.length, res = { ready: false, rules: {}, now: {} };
    if (M < HX.MIN_WINDOWS) { res.why = `only ${M} windows`; return res; }
    res.ready = true;
    const P = [0, 1, 2, 3].map(() => ({ c: new Int32Array(M + 1), s: new Float64Array(M + 1), q: new Float64Array(M + 1) }));
    for (let i = 0; i < M; i++) {
        for (let k = 0; k < 4; k++) { const p = P[k]; p.c[i + 1] = p.c[i]; p.s[i + 1] = p.s[i]; p.q[i + 1] = p.q[i]; }
        const v = pi[i];
        [vs[i], 3].forEach(k => { const p = P[k]; p.c[i + 1]++; p.s[i + 1] += v; p.q[i + 1] += v * v; });
    }
    const W = Math.min(1500, Math.floor(M * 0.6));
    const est = (k, t) => {                       // only windows that had FINISHED by moment t (their start + n <= t)
        const known = t - n + 1;
        if (known < 60) return null;
        const a = Math.max(0, known - W), p = P[k], c = p.c[known] - p.c[a];
        if (c < 40) return null;
        const mean = (p.s[known] - p.s[a]) / c, v = Math.max(1e-9, (p.q[known] - p.q[a]) / c - mean * mean);
        return { c, mean, z: mean / Math.sqrt(v / Math.max(1, c / n)) };
    };
    const all = est(3, M);                       // unconditional view of the whole history
    res.uncond = all ? { mean: all.mean, z: all.z, c: all.c } : null;
    const tStart = Math.max(200, Math.floor(M * 0.35)), step = Math.max(1, n), mid = (tStart + M) / 2;
    for (const rule of ['all', 'state']) {
        let bets = 0, tot = 0, tot2 = 0; const half = [{ b: 0, s: 0 }, { b: 0, s: 0 }];
        for (let t = tStart; t < M; t += step) {
            const e = est(rule === 'all' ? 3 : vs[t], t);
            if (!e || !(e.mean > 0 && e.z >= HX.Z_ENTER)) continue;
            bets++; const r = pi[t]; tot += r; tot2 += r * r;
            const h = half[t < mid ? 0 : 1]; h.b++; h.s += r;
        }
        const mean = bets ? tot / bets : 0, v = bets > 1 ? Math.max(1e-9, tot2 / bets - mean * mean) : 1, z = bets ? mean / Math.sqrt(v / bets) : 0;
        res.rules[rule] = { bets, mean, z, h1: half[0], h2: half[1], valid: bets >= HX.MIN_BETS && mean > 0 && z >= HX.Z_REAL && half[0].b >= 3 && half[1].b >= 3 && half[0].s > 0 && half[1].s > 0 };
        const k = rule === 'all' ? 3 : stateNow;
        res.now[rule] = (k == null) ? null : est(k, M);
    }
    const okNow = r => res.now[r] && res.now[r].mean > 0 && res.now[r].z >= HX.Z_ENTER;
    if (res.rules.all.valid && okNow('all')) { res.verdict = 'ENTER'; res.rule = 'all'; }
    else if (res.rules.state.valid && okNow('state')) { res.verdict = 'ENTER'; res.rule = 'state'; res.state = stateNow; }
    else if (res.rules.state.valid && stateNow != null) { res.verdict = 'ARM'; res.rule = 'state'; }          // proven rule, but this moment doesn't qualify yet
    else res.verdict = (res.uncond && res.uncond.z <= -1.5) ? "AVOID" : "WAIT";
    // for "state" rules remember which volatility states have been paying
    if (res.rules.state.valid) { res.goodStates = [0, 1, 2].filter(k => { const e = est(k, M); return e && e.mean > 0 && e.z >= HX.Z_ENTER; }); }
    return res;
}

async function hxEvaluate(key) {
    const sym = marketDropdown.value;
    const q = await hxQuote(key);
    if (q.error) return { key, error: q.error.message || 'could not quote' };
    const hist = await hgGetHistory(sym, HX.HIST);
    if (!hist) return { key, error: 'no tick history' };
    const W = hxWindows(key, q, hist);
    if (W.error) return { key, q, error: W.error };
    hx.longStd = W.longStd;
    const dec = hxDecide(W.pi, W.vs, W.n, hxNowState());
    return { key, q, n: W.n, M: W.M, dec, label: HG_STRATS[key].a.label + ' + ' + HG_STRATS[key].b.label, setup: `${hgDurLabel(q.dur)}${q.a.off ? `, \u00b1${q.a.off}/${q.b.off}` : ''}`, stake: W.stake };
}

function hxNowState() {
    const T = hv.ticks;
    if (hx.longStd == null || T.length < 22) return null;
    const p = T.slice(-21).map(t => t.p); let s = 0;
    for (let i = 1; i < p.length; i++) s += (p[i] - p[i - 1]) * (p[i] - p[i - 1]);
    return hxStateOf(Math.sqrt(s / 20) / (hx.longStd || 1));
}

function hxScore(c) { return c.error || !c.dec.ready ? -9 : (c.dec.rules[c.dec.rule || 'state'] ? c.dec.rules[c.dec.rule || 'state'].z : -9); }

async function hxScan(userClick) {
    if (hx.scanning) return;
    if (!pkWsOpen()) { logToConsole('[Auto Hedge] Connect the stream first.', 'error-msg'); return; }
    const sel = hgStrategySelect.value;
    if (sel === 'digits' && (hxEl('hx-scope').value !== 'all')) { logToConsole('[Auto Hedge] The Over/Under digit hedge has its own Entry Advisor. Pick a barrier strategy, or choose "Best of all strategies".', 'error-msg'); return; }
    hx.scanning = true; hx.phase = 'scanning'; hgQuoting = true;
    const keys = hxEl('hx-scope').value === 'all' ? HX.KEYS_ALL : [sel];
    const cands = [];
    try {
        for (let i = 0; i < keys.length; i++) {
            hx.msg = `Scanning ${i + 1}/${keys.length}: ${HG_STRATS[keys[i]].a.label} + ${HG_STRATS[keys[i]].b.label}...`; hxRender();
            let c; try { c = await hxEvaluate(keys[i]); } catch (e) { c = { key: keys[i], error: e.message || 'failed' }; }
            cands.push(c);
        }
    } finally { hgQuoting = false; hx.scanning = false; }
    hx.cands = cands; hx.lastScanAt = Date.now();
    const rank = c => c.error || !c.dec.ready ? -99 : ({ ENTER: 3, ARM: 2, WAIT: 1, AVOID: 0 }[c.dec.verdict] * 100 + (c.dec.rules[c.dec.rule || 'state'] ? c.dec.rules[c.dec.rule || 'state'].z : 0));
    cands.sort((a, b) => rank(b) - rank(a));
    const best = cands[0];
    hx.approved = best && !best.error && best.dec.ready && (best.dec.verdict === 'ENTER' || best.dec.verdict === 'ARM') ? best : null;
    const summary = cands.map(c => `${HG_STRATS[c.key].a.label.split(' ')[0]}: ${c.error ? 'n/a' : c.dec.verdict}`).join(', ');
    logToConsole(`[Auto Hedge] Scan done (${cands.length} setup${cands.length > 1 ? 's' : ''}): ${summary}.`, 'system-msg');
    hx.phase = hx.on ? (hx.approved ? 'armed' : 'waiting') : 'off';
    hx.msg = '';
    hxRender();
}

async function hxExecute(c, own) {
    if (hxBudgetBlocks(c)) return;
    hx.phase = 'trading'; hxRender();
    // fresh quote right before buying; if the price of the pair drifted, the evidence no longer applies
    const fresh = await hxQuote(c.key);
    if (fresh.error) { logToConsole(`[Auto Hedge] Skipped: could not re-quote (${fresh.error.message}).`, 'error-msg'); hx.approved = null; hx.phase = 'waiting'; return; }
    const drift = Math.max(Math.abs(fresh.a.q.payout / c.q.a.q.payout - 1), Math.abs(fresh.b.q.payout / c.q.b.q.payout - 1));
    if (drift > 0.04 || fresh.dur.v !== c.q.dur.v || fresh.dur.u !== c.q.dur.u) { logToConsole(`[Auto Hedge] Skipped: payouts moved ${(drift * 100).toFixed(1)}% since the analysis. Re-scanning.`, 'system-msg'); hx.approved = null; hx.lastScanAt = 0; hx.phase = 'waiting'; return; }
    hgStrategySelect.value = c.key; hgStrategySelect.dispatchEvent(new Event('change', { bubbles: true }));
    hgQuotes = fresh;
    if (typeof sbOnQuotes === 'function') sbOnQuotes(); if (typeof hvOnQuotes === 'function') hvOnQuotes();
    const before = hgRunsFired;
    window.hxBypassGate = true;                      // the analysis above replaces the manual "Execute anyway?" prompt
    try { await hgExecuteBarrierHedge(); } finally { window.hxBypassGate = false; }
    hx.watch = { before, since: Date.now(), quiet: 0, netBefore: hgNetPL, own: !!own };
    if (own) hxCountOwn();
    hx.approved = null;
    if (own) hxLogOwn(c); else logToConsole(`[Auto Hedge] Entered ${c.label} (${c.setup}) - rule "${c.dec.rule}", walk-forward record ${c.dec.rules[c.dec.rule].bets} bets, +${(c.dec.rules[c.dec.rule].mean * 100).toFixed(1)}% each (z ${c.dec.rules[c.dec.rule].z.toFixed(1)}).`, 'success-msg');
}

function hxStopAuto(reason) {
    if (!hx.on) return;
    hx.on = false; hx.phase = 'off'; hx.watch = null; hx.approved = null;
    hxEl('btn-hx-start').textContent = 'Start Auto Hedge';
    ['hx-scope', 'hx-interval', 'hx-max'].forEach(id => { hxEl(id).disabled = false; });
    logToConsole(`[Auto Hedge] Stopped${reason ? ' - ' + reason : ''}. ${hx.runs} run${hx.runs === 1 ? '' : 's'}, net ${hx.net >= 0 ? '+' : ''}${hx.net.toFixed(2)}.`, 'system-msg');
    hxRender();
}

async function hxLoop() {
    if (!hx.on || hx.scanning) return;
    if (isTradingLocked()) { hxStopAuto('trading is locked'); return; }
    if (!pkWsOpen()) { hxStopAuto('stream disconnected'); return; }
    if (!hx.watch) { const dayWhy = hxDayBlock(); if (dayWhy) { hxStopAuto(dayWhy); return; } }
    // waiting for the entered hedge to finish
    if (hx.watch) {
        const idle = rgOpenStake() === 0 && rgInFlightStake() === 0 && hgRunsFired > hx.watch.before;
        hx.watch.quiet = idle ? hx.watch.quiet + 1 : 0;
        if (hx.watch.quiet >= 2) {
            const pl = hgNetPL - hx.watch.netBefore;          // the app's own running hedge profit, so it matches the ledger
            hx.runs++; hx.net += pl; if (pl > 0) hx.wins++;
            hxDayAdd(pl);
            logToConsole(`[Auto Hedge] Run ${hx.runs} finished: ${pl >= 0 ? '+' : ''}${pl.toFixed(2)} (total ${hx.net >= 0 ? '+' : ''}${hx.net.toFixed(2)}).`, pl >= 0 ? 'success-msg' : 'error-msg');
            hx.watch = null; hx.lastScanAt = 0; hx.phase = 'waiting';
            if (hx.runs >= (parseInt(hxEl('hx-max').value, 10) || 10)) { hxStopAuto('reached the max number of auto runs'); return; }
        } else if (Date.now() - hx.watch.since > 20 * 60 * 1000) { hx.watch = null; }
        hxRender(); return;
    }
    const every = Math.max(1, parseFloat(hxEl('hx-interval').value) || 3) * 60000;
    if (Date.now() - hx.lastScanAt >= every || (hx.approved === null && hx.lastScanAt === 0)) { await hxScan(false); return; }
    const ap = hx.approved;
    if (!ap) { if (await hxOwnDecision()) return; hxRender(); return; }
    // act on an approved setup
    if (ap.dec.verdict === 'ENTER' && ap.dec.rule === 'all') { await hxExecute(ap); return; }
    const now = hxNowState();
    const good = ap.dec.goodStates || [];
    if (ap.dec.rule === 'state' && now != null && good.includes(now)) { await hxExecute(ap); return; }
    hx.phase = 'armed'; hxRender();
}
setInterval(() => { hxLoop().catch(e => logToConsole(`[Auto Hedge] ${e.message}`, 'error-msg')); }, 1500);

function hxRender() {
    const badge = hxEl('hx-badge'), vEl = hxEl('hx-verdict'), dEl = hxEl('hx-detail'), tEl = hxEl('hx-table');
    if (!badge) return;
    const names = { off: 'OFF', scanning: 'SCANNING', waiting: 'NO EDGE - WAITING', armed: 'ARMED', trading: 'TRADING' };
    badge.textContent = hx.on ? (hx.watch ? 'IN A TRADE' : names[hx.phase] || 'ON') : (hx.scanning ? 'SCANNING' : 'OFF');
    badge.className = 'sb-badge ' + (hx.on ? (hx.phase === 'armed' || hx.watch ? 'sb-on' : 'sb-warn') : '');
    if (hx.scanning) { vEl.textContent = hx.msg; vEl.className = 'system-msg'; dEl.textContent = ''; }
    const best = hx.cands[0];
    if (!hx.scanning) {
        if (!best) { vEl.textContent = 'No scan yet'; vEl.className = 'system-msg'; dEl.textContent = ''; }
        else if (best.error) { vEl.textContent = `Could not assess: ${best.error}`; vEl.className = 'error-msg'; dEl.textContent = ''; }
        else {
            const d = best.dec, r = d.rules && d.rules[d.rule || 'state'];
            const word = { ENTER: 'ENTER NOW', ARM: 'PROVEN - WAITING FOR THE RIGHT MOMENT', WAIT: 'NO PROVEN EDGE - WAITING', AVOID: 'AVOID' }[d.verdict] || 'WAIT';
            vEl.textContent = `${best.label}: ${word}`; vEl.className = d.verdict === 'ENTER' ? 'success-msg' : d.verdict === 'AVOID' ? 'error-msg' : 'system-msg';
            const bits = [];
            if (d.uncond) bits.push(`across all moments it averages ${(d.uncond.mean * 100).toFixed(1)}% per run (z ${d.uncond.z.toFixed(1)})`);
            ['all', 'state'].forEach(k => { const x = d.rules[k]; if (x) bits.push(`${k === 'all' ? 'always' : 'by volatility'} rule walk-forward: ${x.bets} bets, ${x.bets ? (x.mean * 100).toFixed(1) : '0.0'}% each (z ${x.z.toFixed(1)})${x.valid ? ' - PASSED' : ' - not proven'}`); });
            if (d.goodStates && d.goodStates.length) bits.push(`pays in ${d.goodStates.map(k => HX_STATE_NAME[k]).join('/')} volatility; now ${hxNowState() == null ? 'unknown' : HX_STATE_NAME[hxNowState()]}`);
            dEl.textContent = bits.join(' | ');
        }
    }
    if (tEl) {
        tEl.innerHTML = hx.cands.length ? `<table style="width:100%;border-collapse:collapse;font-size:.76rem;"><thead><tr style="text-align:left;color:var(--text-secondary);"><th style="padding:3px 6px;">Strategy</th><th style="padding:3px 6px;">Setup</th><th style="padding:3px 6px;text-align:right;">All-moments</th><th style="padding:3px 6px;">Verdict</th></tr></thead><tbody>` +
            hx.cands.map(c => { const d = c.dec; const col = !d || c.error ? 'var(--text-secondary)' : d.verdict === 'ENTER' ? 'var(--accent-green)' : d.verdict === 'AVOID' ? 'var(--accent-red)' : d.verdict === 'ARM' ? '#f5b942' : 'var(--text-secondary)';
                return `<tr><td style="padding:3px 6px;">${HG_STRATS[c.key].a.label.replace(/ .*/, '')}/${HG_STRATS[c.key].b.label.replace(/ .*/, '')}</td><td style="padding:3px 6px;">${c.error ? '' : c.setup}</td><td style="padding:3px 6px;text-align:right;">${c.error || !d.uncond ? '--' : (d.uncond.mean * 100).toFixed(1) + '%'}</td><td style="padding:3px 6px;color:${col};font-weight:600;">${c.error ? 'n/a' : d.verdict}</td></tr>`; }).join('') + '</tbody></table>' : '';
    }
    const st = hxEl('hx-stats'); if (st) st.textContent = `Auto runs ${hx.runs}, wins ${hx.wins}, net ${hx.net >= 0 ? '+' : ''}${hx.net.toFixed(2)}`;
}
hxEl('btn-hx-scan') && hxEl('btn-hx-scan').addEventListener('click', pkSafe('Auto Hedge', () => hxScan(true)));
hxEl('btn-hx-start') && hxEl('btn-hx-start').addEventListener('click', pkSafe('Auto Hedge', async () => {
    if (hx.on) { hxStopAuto('stopped by you'); return; }
    if (isTradingLocked()) { logToConsole(tradingLockMessage(), 'error-msg'); return; }
    if (!pkWsOpen()) { logToConsole('Error: connect the stream first.', 'error-msg'); return; }
    const dayWhy = hxDayBlock();
    if (dayWhy) { logToConsole(`[Auto Hedge] Not started: ${dayWhy}. It resets tomorrow, or change the daily target / limit.`, 'error-msg'); return; }
    if (hxTargetAmt() > 0 && hxEl('hx-scope').value !== 'all') { hxEl('hx-scope').value = 'all'; logToConsole('[Auto Hedge] A daily target is set, so it will choose among all strategies.', 'system-msg'); }
    hx.on = true; hx.runs = 0; hx.net = 0; hx.wins = 0; hx.approved = null; hx.lastScanAt = 0; hx.watch = null; hx.phase = 'scanning';
    hxEl('btn-hx-start').textContent = 'Stop Auto Hedge';
    ['hx-scope', 'hx-interval', 'hx-max'].forEach(id => { hxEl(id).disabled = true; });
    logToConsole('[Auto Hedge] Started. It will scan, trade only setups that pass the walk-forward test, and wait otherwise.', 'success-msg');
    hxRender();
}));
setInterval(hxRender, 1500);



// =====================================================================================================
// AUTO DECISION: DAILY TARGET, LOSS LIMIT AND "OWN DECISION"
//   - Daily target: the profit % of every setup is worked out from what is left of today's target, so the
//     engine asks for just enough payout to land on the target (see Auto profit %), and it stops for the
//     day once the target is reached.
//   - Loss limit: it also stops for the day if it is down by your limit, and it will not enter a run that
//     could lose more than what is left of that limit.
//   - Own decision (optional, off by default): when no strategy passes the proof test, it may still trade
//     the best available setup. That setup has NO proven edge. It is limited to a few runs a day, it uses
//     the same stake as everything else (never increased after a loss), and it refuses setups that have
//     been costing more than 12% per run.
// =====================================================================================================
const HX_FB_FLOOR = -0.12;
let hxDayState = null;
const hxToday = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function hxDayGet() {
    if (hxDayState && hxDayState.date === hxToday()) return hxDayState;
    let s = null;
    try { s = JSON.parse(localStorage.getItem('hx_day') || 'null'); } catch (e) { /* ignore */ }
    hxDayState = (s && s.date === hxToday()) ? s : { date: hxToday(), net: 0, runs: 0, fb: 0 };
    return hxDayState;
}
function hxDaySave() { try { localStorage.setItem('hx_day', JSON.stringify(hxDayState)); } catch (e) { /* ignore */ } }
function hxDayAdd(pl) { const d = hxDayGet(); d.net += pl; d.runs++; hxDaySave(); }
function hxCountOwn() { const d = hxDayGet(); d.fb++; hxDaySave(); }

const hxNum = id => { const el = hxEl(id); const v = el ? parseFloat(el.value) : 0; return v > 0 ? v : 0; };
const hxTargetAmt = () => hxNum('hx-target');
const hxLossLimit = () => hxNum('hx-dayloss');
const hxTargetRemaining = () => hxTargetAmt() - hxDayGet().net;

// Reason to stop for today (or null).
function hxDayBlock() {
    const d = hxDayGet(), t = hxTargetAmt(), L = hxLossLimit();
    if (t > 0 && d.net >= t - 0.004) return `daily target of $${t.toFixed(2)} reached (+$${d.net.toFixed(2)} today)`;
    if (L > 0 && d.net <= -L + 0.004) return `daily loss limit of $${L.toFixed(2)} reached (-$${Math.abs(d.net).toFixed(2)} today)`;
    return null;
}
// A run can lose both stakes; do not start one that could take today past the loss limit.
function hxBudgetBlocks(c) {
    const L = hxLossLimit();
    if (!L) return false;
    const left = L + hxDayGet().net, worst = (c && c.stake) || 0;
    if (left < worst - 0.004) {
        hxStopAuto(`only $${Math.max(0, left).toFixed(2)} of today's $${L.toFixed(2)} loss limit is left, less than the $${worst.toFixed(2)} this run can lose`);
        return true;
    }
    return false;
}
// The % each setup must pay: sized from the target still needed (nearest of daily / session / challenge).
function hxPct(key, strat) {
    if (hxTargetAmt() > 0) { const i = hgAutoPctInfo(key, true); if (i.ok) return i.pct; }
    return (key === hgStrategySelect.value ? parseFloat(hgMinProfit.value) : 0) || strat.defaultMin || 100;
}

// Own decision: the best of what was scanned, judged on its recent average result per run. It can also say no.
function hxPickOwn() {
    const ok = (hx.cands || []).filter(c => !c.error && c.dec && c.dec.ready && c.dec.verdict !== 'AVOID' && c.dec.uncond && isFinite(c.dec.uncond.mean));
    if (!ok.length) return { none: 'no setup could be assessed' };
    ok.sort((a, b) => (b.dec.uncond.mean - a.dec.uncond.mean) || (b.dec.uncond.z - a.dec.uncond.z));
    const best = ok[0];
    if (best.dec.uncond.mean < HX_FB_FLOOR) return { none: `even the best setup (${best.label}) has averaged ${(best.dec.uncond.mean * 100).toFixed(1)}% per run`, best };
    return { pick: best };
}
function hxLogOwn(c) {
    logToConsole(`[Auto Hedge] No setup passed the proof test, so this is its OWN DECISION (no proven edge): ${c.label} (${c.setup}), the best available. Over the recent history it averaged ${(c.dec.uncond.mean * 100).toFixed(1)}% per run. Own-decision run ${hxDayGet().fb} of ${Math.max(1, parseInt(hxEl('hx-fb-max').value, 10) || 3)} today.`, 'system-msg');
}
async function hxOwnDecision() {
    const fb = hxEl('hx-fallback');
    if (!fb || !fb.checked || hxTargetAmt() <= 0) return false;
    if (hx.scanning || hx.watch || hx.lastScanAt === 0 || hx.ownStamp === hx.lastScanAt) return false;   // one decision per scan
    hx.ownStamp = hx.lastScanAt;
    const max = Math.max(1, parseInt(hxEl('hx-fb-max').value, 10) || 3);
    if (hxDayGet().fb >= max) { logToConsole(`[Auto Hedge] Own-decision limit for today (${max}) reached. It will now only trade setups that pass the proof test.`, 'system-msg'); return false; }
    const r = hxPickOwn();
    if (!r.pick) { logToConsole(`[Auto Hedge] No proven edge, and its own decision is to skip this round: ${r.none}.`, 'system-msg'); return false; }
    await hxExecute(r.pick, true);
    return true;
}

function hxTargetRender() {
    const el = hxEl('hx-target-line');
    if (!el) return;
    const t = hxTargetAmt(), L = hxLossLimit(), d = hxDayGet();
    if (!t && !L) { el.textContent = ''; return; }
    const bits = [`Today (this tool's runs): ${d.net >= 0 ? '+' : '-'}$${Math.abs(d.net).toFixed(2)}${t ? ` of $${t.toFixed(2)} target` : ''}`];
    if (L) bits.push(`stops if down $${L.toFixed(2)}`);
    const fb = hxEl('hx-fallback');
    if (fb && fb.checked) bits.push(`own-decision runs ${d.fb}/${Math.max(1, parseInt(hxEl('hx-fb-max').value, 10) || 3)}`);
    el.textContent = bits.join(' \u00b7 ');
}
// remember the settings between visits
(function hxCfgInit() {
    const ids = ['hx-target', 'hx-dayloss', 'hx-fb-max'];
    try {
        const c = JSON.parse(localStorage.getItem('hx_cfg') || 'null');
        if (c) { ids.forEach(id => { if (c[id] != null && hxEl(id)) hxEl(id).value = c[id]; }); if (hxEl('hx-fallback')) hxEl('hx-fallback').checked = !!c.fallback; }
    } catch (e) { /* defaults */ }
    const save = () => { try { const c = { fallback: !!(hxEl('hx-fallback') || {}).checked }; ids.forEach(id => { c[id] = hxEl(id).value; }); localStorage.setItem('hx_cfg', JSON.stringify(c)); } catch (e) { /* ignore */ } hxTargetRender(); };
    ids.concat(['hx-fallback']).forEach(id => { const el = hxEl(id); if (el) el.addEventListener('change', save); });
})();
setInterval(hxTargetRender, 1500);


// =====================================================================================================
// SENTINEL - flat-stake Differs with a built-in edge audit.
// Differs on the digit that just printed (bought the instant it prints -> enters on the very next tick).
// Flat stake, pacing gap, pause after a losing streak, hard run limits. Everything is fully separate from
// the other engines; trades still flow through the shared ledger / Session / Challenge watcher as usual.
// (var + hoisted functions on purpose: updateTradeControlsState can run before this block is reached.)
// =====================================================================================================
var sentinelActiveContractIds = new Set();
var sentinel = {
    tag: 'Sentinel', auto: false, busy: false, token: null, contractId: null, watchdog: null,
    ticksSince: 1e9, pauseTicks: 0, lossStreak: 0, errStreak: 0, fired: 0,
    wins: 0, losses: 0, net: 0, ratioSum: 0
};

function senEl(id) { return document.getElementById('sen-' + id); }

function sentinelCfg() {
    const num = (id, def, min, max) => {
        const v = parseFloat(senEl(id) && senEl(id).value);
        return Math.min(max, Math.max(min, Number.isFinite(v) ? v : def));
    };
    return {
        stake: Math.round(num('stake', 1, 0.5, 100000) * 100) / 100,
        duration: Math.round(num('duration', 1, 1, 10)),
        gap: Math.round(num('gap', 5, 1, 200)),
        max: Math.round(num('max', 50, 1, 1000)),
        streak: Math.round(num('streak', 2, 1, 10)),
        pause: Math.round(num('pause', 30, 1, 1000)),
        sl: num('sl', 10, 1, 1e9),
        tp: num('tp', 5, 1, 1e9)
    };
}

function sentinelWilson(w, n) {
    if (!n) return null;
    const z = 1.96, p = w / n, d = 1 + (z * z) / n;
    const centre = (p + (z * z) / (2 * n)) / d;
    const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
    return { lo: Math.max(0, centre - half), hi: Math.min(1, centre + half) };
}

function sentinelRender() {
    if (!senEl('status')) return;
    const S = sentinel, n = S.wins + S.losses;
    const pct = v => (v * 100).toFixed(1) + '%';
    senEl('status').textContent = !S.auto ? 'Idle' : S.pauseTicks > 0 ? `Paused (${S.pauseTicks} ticks)` : S.busy ? 'Trade open' : 'Watching';
    const net = senEl('net');
    net.textContent = (S.net < 0 ? '-$' : '$') + Math.abs(S.net).toFixed(2);
    net.style.color = S.net < 0 ? 'var(--accent-red)' : S.net > 0 ? 'var(--accent-green)' : '';
    senEl('trades').textContent = S.fired;
    senEl('wl').textContent = `${S.wins}W / ${S.losses}L`;
    if (!n) {
        ['winrate', 'range', 'breakeven', 'edge'].forEach(k => { senEl(k).textContent = '--'; });
        senEl('verdict').textContent = 'Collecting data...';
        return;
    }
    const p = S.wins / n, ci = sentinelWilson(S.wins, n);
    senEl('winrate').textContent = pct(p);
    senEl('range').textContent = `${pct(ci.lo)} - ${pct(ci.hi)}`;
    if (!S.wins) {
        senEl('breakeven').textContent = '--';
        senEl('edge').textContent = '--';
        senEl('verdict').textContent = `Collecting data (${n}/200 settled)...`;
        return;
    }
    const ratio = S.ratioSum / S.wins;             // profit per $1 staked on a win, from the real payouts
    const be = 1 / (1 + ratio);                    // break-even win probability
    senEl('breakeven').textContent = pct(be);
    const edge = p - be;
    senEl('edge').textContent = (edge >= 0 ? '+' : '') + (edge * 100).toFixed(1) + ' pts';
    senEl('edge').style.color = edge < 0 ? 'var(--accent-red)' : 'var(--accent-green)';
    let verdict;
    if (n < 200) verdict = `Collecting data (${n}/200 settled) - too few trades to judge.`;
    else if (ci.hi < be) verdict = 'Losing, confirmed at 95% - stop, this is costing you.';
    else if (ci.lo > be) verdict = 'Above break-even at 95% - keep verifying with more trades before trusting it.';
    else verdict = 'No measurable edge (break-even is inside the range) - expect the small built-in cost over time.';
    senEl('verdict').textContent = verdict;
}

function sentinelSetReady(isReady) {
    const b = document.getElementById('btn-toggle-sentinel');
    if (!b) return;
    b.disabled = !isReady;
    if (!isReady && sentinel && sentinel.auto) toggleSentinel(false);
}

function toggleSentinel(state) {
    const b = document.getElementById('btn-toggle-sentinel');
    if (state) {
        if (isTradingLocked()) { logToConsole(tradingLockMessage(), "error-msg"); return; }
        if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) return;
    }
    const S = sentinel;
    S.auto = state;
    if (b) { b.textContent = state ? 'Stop Sentinel' : 'Start Sentinel'; b.classList.toggle('stream-active', state); }
    ['stake', 'duration', 'gap', 'max', 'streak', 'pause', 'sl', 'tp'].forEach(k => { if (senEl(k)) senEl(k).disabled = state; });
    if (state) {
        clearTimeout(S.watchdog);
        Object.assign(S, { busy: false, token: null, contractId: null, ticksSince: 1e9, pauseTicks: 0, lossStreak: 0, errStreak: 0, fired: 0, wins: 0, losses: 0, net: 0, ratioSum: 0 });
        const c = sentinelCfg();
        logToConsole(`[Sentinel] Started: flat $${c.stake.toFixed(2)} Differs, one trade per ${c.gap}+ ticks, pause ${c.pause} ticks after ${c.streak} loss(es) in a row, stop at -$${c.sl}/+$${c.tp} or ${c.max} trades.`);
    } else {
        logToConsole("[Sentinel] Stopped.");
    }
    sentinelRender();
}

function sentinelOnTick(digit) {
    const S = sentinel;
    if (!S || !S.auto) return;
    S.ticksSince += 1;
    if (isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        toggleSentinel(false);
        return;
    }
    if (S.pauseTicks > 0) {
        S.pauseTicks -= 1;
        if (S.pauseTicks === 0) logToConsole("[Sentinel] Pause over - watching again.");
        sentinelRender();
        return;
    }
    if (S.busy) return;
    const c = sentinelCfg();
    if (S.ticksSince < c.gap) return;
    if (S.fired >= c.max) { logToConsole(`[Sentinel] Max trades (${c.max}) reached - stopped.`); toggleSentinel(false); return; }
    sentinelFire(digit, c);
}

function sentinelFire(digit, c) {
    const S = sentinel;
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) return;
    const token = `SENTINEL_${Date.now()}`;
    S.busy = true; S.token = token; S.contractId = null; S.ticksSince = 0; S.fired += 1;
    challengeBatchExpectedCounts[token] = 1;
    optionsWebSocket.send(JSON.stringify({
        "buy": 1,
        "price": c.stake,
        "subscribe": 1,
        "parameters": {
            "amount": c.stake,
            "basis": "stake",
            "contract_type": "DIGITDIFF",
            "currency": currencyText.textContent || "USD",
            "duration": c.duration,
            "duration_unit": "t",
            "underlying_symbol": marketDropdown.value,
            "barrier": String(digit)
        },
        "passthrough": { "bulkRunId": token }
    }));
    logToConsole(`[Sentinel] Digit ${digit} printed -> Differs ${digit}, flat $${c.stake.toFixed(2)} (trade ${S.fired}/${c.max}).`);
    patternArmWatchdog(S, c.duration * 3000 + 20000,
        () => S.busy,
        () => S.contractId,
        () => { S.busy = false; logToConsole("[Sentinel] A trade did not report back in time - released, carrying on.", "error-msg"); sentinelRender(); });
    sentinelRender();
}

function sentinelOnReceipt(contractId, token) {
    if (sentinel.token === token) sentinel.contractId = contractId;
}

function sentinelEarlyUpdate(c) {
    if (!c || !c.contract_id || !sentinelActiveContractIds.has(c.contract_id)) return;
    if (c.status === "won" || c.status === "lost") {
        sentinelActiveContractIds.delete(c.contract_id);
        sentinelOnSettled(c);
    }
}

function sentinelOnSettled(contract) {
    const S = sentinel;
    clearTimeout(S.watchdog);
    S.busy = false;
    S.errStreak = 0;
    const p = Number(contract.profit) || 0;
    const stake = Number(contract.buy_price) || sentinelCfg().stake;
    const won = contract.status === "won";
    S.net = Math.round((S.net + p) * 100) / 100;
    if (won) { S.wins += 1; S.ratioSum += p / stake; S.lossStreak = 0; }
    else { S.losses += 1; S.lossStreak += 1; }
    logToConsole(`[Sentinel] ${won ? 'Won' : 'Lost'} ${p >= 0 ? '+' : ''}${p.toFixed(2)} | run P/L ${S.net >= 0 ? '+' : ''}${S.net.toFixed(2)}`, won ? "success-msg" : "error-msg");
    if (S.auto) {
        const c = sentinelCfg();
        if (S.net <= -c.sl) { logToConsole(`[Sentinel] Stop loss hit (${S.net.toFixed(2)}) - stopped.`, "error-msg"); toggleSentinel(false); }
        else if (S.net >= c.tp) { logToConsole(`[Sentinel] Take profit hit (+${S.net.toFixed(2)}) - stopped.`, "success-msg"); toggleSentinel(false); }
        else if (S.fired >= c.max) { logToConsole(`[Sentinel] Max trades (${c.max}) reached - stopped.`); toggleSentinel(false); }
        else if (S.lossStreak >= c.streak) {
            S.pauseTicks = c.pause; S.lossStreak = 0;
            logToConsole(`[Sentinel] ${c.streak} loss(es) in a row - pausing ${c.pause} ticks.`, "error-msg");
        }
    }
    sentinelRender();
}

function sentinelOnError(message) {
    const S = sentinel;
    clearTimeout(S.watchdog);
    S.busy = false;
    S.errStreak += 1;
    S.fired = Math.max(0, S.fired - 1);
    logToConsole(`[Sentinel] A trade failed to open (${message}).`, "error-msg");
    if (S.auto && S.errStreak >= 3) { logToConsole("[Sentinel] 3 failed trades in a row - stopped.", "error-msg"); toggleSentinel(false); }
    sentinelRender();
}

(function initSentinel() {
    const b = document.getElementById('btn-toggle-sentinel');
    if (b) b.addEventListener('click', () => toggleSentinel(!sentinel.auto));
    sentinelRender();
})();


// =====================================================================================================
// UNDER EDGE - Under-only specialist. Picks the Under barrier from LIVE quotes (cheapest expected cost),
// flat stake, pacing gap, pause after a losing streak, hard run limits and a built-in edge audit.
// Separate from every other engine; trades still flow through the shared ledger / Session / Challenge watcher.
// (var + hoisted functions on purpose: updateTradeControlsState can run before this block is reached.)
// =====================================================================================================
var underEdgeActiveContractIds = new Set();
var underEdge = {
    tag: 'Under Edge', auto: false, starting: false, busy: false, token: null, contractId: null, watchdog: null,
    barrier: null, ticksSince: 1e9, hiRun: 0, pauseTicks: 0, lossStreak: 0, errStreak: 0, fired: 0,
    wins: 0, losses: 0, net: 0, ratioSum: 0, quotes: {}
};

function ueEl(id) { return document.getElementById('ue-' + id); }

function underEdgeCfg() {
    const num = (id, def, min, max) => {
        const v = parseFloat(ueEl(id) && ueEl(id).value);
        return Math.min(max, Math.max(min, Number.isFinite(v) ? v : def));
    };
    return {
        stake: Math.round(num('stake', 1, 0.5, 100000) * 100) / 100,
        duration: Math.round(num('duration', 1, 1, 10)),
        gap: Math.round(num('gap', 5, 1, 200)),
        max: Math.round(num('max', 50, 1, 1000)),
        streak: Math.round(num('streak', 2, 1, 10)),
        pause: Math.round(num('pause', 30, 1, 1000)),
        sl: num('sl', 10, 1, 1e9),
        tp: num('tp', 5, 1, 1e9),
        highRun: Math.round(num('highrun', 2, 1, 8)),
        entry: ueEl('entry') ? ueEl('entry').value : 'pace',
        barrierSetting: ueEl('barrier') ? ueEl('barrier').value : 'auto'
    };
}

// Expected result per $1 staked for Under b: win chance b/10, quoted payout / stake on a win.
function underEdgeEV(b, q) { return (b / 10) * (q.payout / q.ask) - 1; }

async function underEdgeCompare() {
    const S = underEdge;
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) return null;
    const c = underEdgeCfg();
    const cmp = document.getElementById('btn-ue-compare');
    if (cmp) cmp.disabled = true;
    ueEl('quotes').textContent = 'Asking Deriv for live quotes on Under 1 to 9...';
    const quotes = {};
    for (let b = 1; b <= 9; b++) {
        const base = { proposal: 1, amount: c.stake, basis: 'stake', contract_type: 'DIGITUNDER', currency: currencyText.textContent || 'USD', duration: c.duration, duration_unit: 't', barrier: String(b) };
        let r = await hgProposal({ ...base, underlying_symbol: marketDropdown.value });
        if (!r.proposal) r = await hgProposal({ ...base, symbol: marketDropdown.value });
        if (r.proposal && Number(r.proposal.ask_price) > 0 && Number(r.proposal.payout) > 0) {
            quotes[b] = { ask: Number(r.proposal.ask_price), payout: Number(r.proposal.payout) };
        }
    }
    S.quotes = quotes;
    underEdgeRenderQuotes();
    if (cmp) cmp.disabled = !(optionsWebSocket && optionsWebSocket.readyState === WebSocket.OPEN) || S.auto;
    return quotes;
}

function underEdgeBest(quotes) {
    let best = null;
    for (let b = 5; b <= 9; b++) {
        const q = quotes[b];
        if (!q) continue;
        const ev = underEdgeEV(b, q);
        if (!best || ev > best.ev) best = { b, ev };
    }
    return best;
}

function underEdgeRenderQuotes() {
    const box = ueEl('quotes');
    const q = underEdge.quotes;
    const rows = [];
    for (let b = 9; b >= 1; b--) if (q[b]) rows.push(b);
    if (!rows.length) { box.textContent = 'No quotes came back - check the market / duration and try again.'; return; }
    const best = underEdgeBest(q);
    const evs = rows.map(b => underEdgeEV(b, q[b]));
    const cheapestAny = rows[evs.indexOf(Math.max(...evs))];
    let html = '<table style="width:100%; border-collapse: collapse; font-size: 0.78rem;"><tr style="text-align:left;">' +
        '<th>Contract</th><th>Win chance</th><th>Pays (per $1)</th><th>Expected result per $1</th></tr>';
    rows.forEach(b => {
        const ev = underEdgeEV(b, q[b]);
        const mark = best && b === best.b ? ' &larr; Auto pick' : (b === cheapestAny && (!best || b !== best.b) ? ' (cheapest overall)' : '');
        html += `<tr${best && b === best.b ? ' style="font-weight:bold;"' : ''}><td>Under ${b}</td><td>${b * 10}%</td>` +
            `<td>$${(q[b].payout / q[b].ask).toFixed(3)}</td><td style="color: var(${ev < 0 ? '--accent-red' : '--accent-green'});">${ev >= 0 ? '+' : ''}${(ev * 100).toFixed(2)}%${mark}</td></tr>`;
    });
    box.innerHTML = html + '</table>';
}

function underEdgeRender() {
    if (!ueEl('status')) return;
    const S = underEdge, n = S.wins + S.losses;
    const pct = v => (v * 100).toFixed(1) + '%';
    ueEl('status').textContent = S.starting ? 'Quoting...' : !S.auto ? 'Idle' : S.pauseTicks > 0 ? `Paused (${S.pauseTicks} ticks)` : S.busy ? 'Trade open' : 'Watching';
    ueEl('contract').textContent = S.barrier ? `Under ${S.barrier} (${S.barrier * 10}% win)` : '--';
    const net = ueEl('net');
    net.textContent = (S.net < 0 ? '-$' : '$') + Math.abs(S.net).toFixed(2);
    net.style.color = S.net < 0 ? 'var(--accent-red)' : S.net > 0 ? 'var(--accent-green)' : '';
    ueEl('trades').textContent = S.fired;
    ueEl('wl').textContent = `${S.wins}W / ${S.losses}L`;
    const q = S.barrier && S.quotes[S.barrier];
    let be = null;
    if (q) be = 1 / (q.payout / q.ask);                     // break-even win chance from the live quote
    else if (S.wins) be = 1 / (1 + S.ratioSum / S.wins);    // or from the payouts actually received
    ueEl('breakeven').textContent = be ? pct(be) : '--';
    if (!n) {
        ueEl('winrate').textContent = '--'; ueEl('range').textContent = '--'; ueEl('edge').textContent = '--';
        ueEl('verdict').textContent = 'Collecting data...';
        return;
    }
    const p = S.wins / n, ci = sentinelWilson(S.wins, n);
    ueEl('winrate').textContent = pct(p);
    ueEl('range').textContent = `${pct(ci.lo)} - ${pct(ci.hi)}`;
    if (!be) { ueEl('edge').textContent = '--'; ueEl('verdict').textContent = `Collecting data (${n}/200 settled)...`; return; }
    const edge = p - be;
    ueEl('edge').textContent = (edge >= 0 ? '+' : '') + (edge * 100).toFixed(1) + ' pts';
    ueEl('edge').style.color = edge < 0 ? 'var(--accent-red)' : 'var(--accent-green)';
    let verdict;
    if (n < 200) verdict = `Collecting data (${n}/200 settled) - too few trades to judge.`;
    else if (ci.hi < be) verdict = 'Losing, confirmed at 95% - stop, this is costing you.';
    else if (ci.lo > be) verdict = 'Above break-even at 95% - keep verifying with more trades before trusting it.';
    else verdict = 'No measurable edge (break-even is inside the range) - expect the small built-in cost over time.';
    ueEl('verdict').textContent = verdict;
}

function underEdgeSetReady(isReady) {
    const b = document.getElementById('btn-toggle-ue');
    const cmp = document.getElementById('btn-ue-compare');
    if (!b) return;
    b.disabled = !isReady;
    if (cmp) cmp.disabled = !isReady || underEdge.auto;
    if (!isReady && underEdge && (underEdge.auto || underEdge.starting)) toggleUnderEdge(false);
}

async function toggleUnderEdge(state) {
    const S = underEdge;
    const b = document.getElementById('btn-toggle-ue');
    const lockIds = ['barrier', 'entry', 'highrun', 'stake', 'duration', 'gap', 'max', 'streak', 'pause', 'sl', 'tp'];
    const setUi = on => {
        if (b) { b.textContent = on ? 'Stop Under Edge' : 'Start Under Edge'; b.classList.toggle('stream-active', on); }
        lockIds.forEach(k => { if (ueEl(k)) ueEl(k).disabled = on; });
        const cmp = document.getElementById('btn-ue-compare');
        if (cmp) cmp.disabled = on || !(optionsWebSocket && optionsWebSocket.readyState === WebSocket.OPEN);
    };
    if (!state) {
        S.auto = false; S.starting = false;
        setUi(false);
        logToConsole("[Under Edge] Stopped.");
        underEdgeRender();
        return;
    }
    if (S.auto || S.starting) return;
    if (isTradingLocked()) { logToConsole(tradingLockMessage(), "error-msg"); return; }
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) return;

    const c = underEdgeCfg();
    S.starting = true;
    setUi(true);
    underEdgeRender();
    let barrier;
    if (c.barrierSetting === 'auto') {
        const quotes = await underEdgeCompare();          // fresh live quotes at start
        if (!S.starting) return;                          // stopped while quoting
        const best = quotes && underEdgeBest(quotes);
        if (best) {
            barrier = best.b;
            logToConsole(`[Under Edge] Auto picked Under ${barrier}: cheapest of Under 5-9 right now (expected ${(best.ev * 100).toFixed(2)}% per $1 staked).`);
        } else {
            barrier = 9;
            logToConsole("[Under Edge] Could not get live quotes - falling back to Under 9.", "error-msg");
        }
    } else {
        barrier = parseInt(c.barrierSetting, 10);
        if (!Object.keys(S.quotes).length) underEdgeCompare();   // quote in the background so break-even shows
    }
    if (!S.starting) return;
    clearTimeout(S.watchdog);
    Object.assign(S, { auto: true, starting: false, barrier, busy: false, token: null, contractId: null, ticksSince: 1e9, hiRun: 0,
        pauseTicks: 0, lossStreak: 0, errStreak: 0, fired: 0, wins: 0, losses: 0, net: 0, ratioSum: 0 });
    logToConsole(`[Under Edge] Started: Under ${barrier}, flat $${c.stake.toFixed(2)}, ${c.entry === 'high' ? `after ${c.highRun} digit(s) of ${barrier}+ in a row` : `every ${c.gap}+ ticks`}, pause ${c.pause} ticks after ${c.streak} loss(es) in a row, stop at -$${c.sl}/+$${c.tp} or ${c.max} trades.`);
    underEdgeRender();
}

function underEdgeOnTick(digit) {
    const S = underEdge;
    if (!S || !S.auto) return;
    S.ticksSince += 1;
    S.hiRun = digit >= S.barrier ? S.hiRun + 1 : 0;
    if (isTradingLocked()) {
        logToConsole(tradingLockMessage(), "error-msg");
        toggleUnderEdge(false);
        return;
    }
    if (S.pauseTicks > 0) {
        S.pauseTicks -= 1;
        if (S.pauseTicks === 0) logToConsole("[Under Edge] Pause over - watching again.");
        underEdgeRender();
        return;
    }
    if (S.busy) return;
    const c = underEdgeCfg();
    if (S.ticksSince < c.gap) return;
    if (c.entry === 'high' && S.hiRun < c.highRun) return;
    if (S.fired >= c.max) { logToConsole(`[Under Edge] Max trades (${c.max}) reached - stopped.`); toggleUnderEdge(false); return; }
    underEdgeFire(digit, c);
}

function underEdgeFire(digit, c) {
    const S = underEdge;
    if (!optionsWebSocket || optionsWebSocket.readyState !== WebSocket.OPEN) return;
    const token = `UNDEREDGE_${Date.now()}`;
    S.busy = true; S.token = token; S.contractId = null; S.ticksSince = 0; S.hiRun = 0; S.fired += 1;
    challengeBatchExpectedCounts[token] = 1;
    optionsWebSocket.send(JSON.stringify({
        "buy": 1,
        "price": c.stake,
        "subscribe": 1,
        "parameters": {
            "amount": c.stake,
            "basis": "stake",
            "contract_type": "DIGITUNDER",
            "currency": currencyText.textContent || "USD",
            "duration": c.duration,
            "duration_unit": "t",
            "underlying_symbol": marketDropdown.value,
            "barrier": String(S.barrier)
        },
        "passthrough": { "bulkRunId": token }
    }));
    logToConsole(`[Under Edge] Digit ${digit} printed -> Under ${S.barrier}, flat $${c.stake.toFixed(2)} (trade ${S.fired}/${c.max}).`);
    patternArmWatchdog(S, c.duration * 3000 + 20000,
        () => S.busy,
        () => S.contractId,
        () => { S.busy = false; logToConsole("[Under Edge] A trade did not report back in time - released, carrying on.", "error-msg"); underEdgeRender(); });
    underEdgeRender();
}

function underEdgeOnReceipt(contractId, token) {
    if (underEdge.token === token) underEdge.contractId = contractId;
}

function underEdgeEarlyUpdate(c) {
    if (!c || !c.contract_id || !underEdgeActiveContractIds.has(c.contract_id)) return;
    if (c.status === "won" || c.status === "lost") {
        underEdgeActiveContractIds.delete(c.contract_id);
        underEdgeOnSettled(c);
    }
}

function underEdgeOnSettled(contract) {
    const S = underEdge;
    clearTimeout(S.watchdog);
    S.busy = false;
    S.errStreak = 0;
    const p = Number(contract.profit) || 0;
    const stake = Number(contract.buy_price) || underEdgeCfg().stake;
    const won = contract.status === "won";
    S.net = Math.round((S.net + p) * 100) / 100;
    if (won) { S.wins += 1; S.ratioSum += p / stake; S.lossStreak = 0; }
    else { S.losses += 1; S.lossStreak += 1; }
    logToConsole(`[Under Edge] ${won ? 'Won' : 'Lost'} ${p >= 0 ? '+' : ''}${p.toFixed(2)} | run P/L ${S.net >= 0 ? '+' : ''}${S.net.toFixed(2)}`, won ? "success-msg" : "error-msg");
    if (S.auto) {
        const c = underEdgeCfg();
        if (S.net <= -c.sl) { logToConsole(`[Under Edge] Stop loss hit (${S.net.toFixed(2)}) - stopped.`, "error-msg"); toggleUnderEdge(false); }
        else if (S.net >= c.tp) { logToConsole(`[Under Edge] Take profit hit (+${S.net.toFixed(2)}) - stopped.`, "success-msg"); toggleUnderEdge(false); }
        else if (S.fired >= c.max) { logToConsole(`[Under Edge] Max trades (${c.max}) reached - stopped.`); toggleUnderEdge(false); }
        else if (S.lossStreak >= c.streak) {
            S.pauseTicks = c.pause; S.lossStreak = 0;
            logToConsole(`[Under Edge] ${c.streak} loss(es) in a row - pausing ${c.pause} ticks.`, "error-msg");
        }
    }
    underEdgeRender();
}

function underEdgeOnError(message) {
    const S = underEdge;
    clearTimeout(S.watchdog);
    S.busy = false;
    S.errStreak += 1;
    S.fired = Math.max(0, S.fired - 1);
    logToConsole(`[Under Edge] A trade failed to open (${message}).`, "error-msg");
    if (S.auto && S.errStreak >= 3) { logToConsole("[Under Edge] 3 failed trades in a row - stopped.", "error-msg"); toggleUnderEdge(false); }
    underEdgeRender();
}

(function initUnderEdge() {
    const b = document.getElementById('btn-toggle-ue');
    if (b) b.addEventListener('click', () => toggleUnderEdge(!(underEdge.auto || underEdge.starting)));
    const cmp = document.getElementById('btn-ue-compare');
    if (cmp) cmp.addEventListener('click', () => underEdgeCompare());
    underEdgeRender();
})();
