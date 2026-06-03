// ==========================================================================
// CONFIGURAÇÕES DA API TAGOIO
// ==========================================================================
const API_TOKEN = 'ee78d47e-422b-45c4-8664-a9c3d6065b21';
const BASE_URL = 'https://api.tago.io/data';

const VARIABLES = {
    pessoas_atuais: {
        endpoint: `${BASE_URL}?variable=pessoas_atuais&qty=15`,
        elementId: 'val-pessoas_atuais',
        timeId: 'time-pessoas_atuais',
        badgeId: 'badge-pessoas_atuais',
        trendId: 'trend-pessoas_atuais',
        chartColor: '#6366f1',
        chartInstance: null,
        lastValue: null
    },
    total_entradas: {
        endpoint: `${BASE_URL}?variable=total_entradas&qty=15`,
        elementId: 'val-total_entradas',
        timeId: 'time-total_entradas',
        badgeId: 'badge-total_entradas',
        trendId: 'trend-total_entradas',
        chartColor: '#10b981',
        chartInstance: null,
        lastValue: null
    },
    total_saidas: {
        endpoint: `${BASE_URL}?variable=total_saidas&qty=15`,
        elementId: 'val-total_saidas',
        timeId: 'time-total_saidas',
        badgeId: 'badge-total_saidas',
        trendId: 'trend-total_saidas',
        chartColor: '#f59e0b',
        chartInstance: null,
        lastValue: null
    }
};

// ==========================================================================
// ESTADO GLOBAL DA APLICAÇÃO
// ==========================================================================
let updateInterval = 5; // segundos
let timerCountdown = updateInterval;
let timerId = null;
let isSimulationMode = false;

// Configuração base de gráficos Sparkline
function getSparklineConfig(color) {
    return {
        chart: {
            type: 'area',
            height: 70,
            sparkline: {
                enabled: true
            },
            animations: {
                enabled: true,
                easing: 'smooth',
                speed: 600,
                dynamicAnimation: {
                    enabled: true,
                    speed: 350
                }
            },
            toolbar: {
                show: false
            }
        },
        stroke: {
            curve: 'smooth',
            width: 2.5
        },
        fill: {
            type: 'gradient',
            gradient: {
                shadeIntensity: 1,
                opacityFrom: 0.45,
                opacityTo: 0.05,
                stops: [0, 90, 100]
            }
        },
        series: [{
            name: 'Valor',
            data: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] // Dados iniciais vazios
        }],
        colors: [color],
        tooltip: {
            fixed: {
                enabled: false
            },
            x: {
                show: false
            },
            y: {
                title: {
                    formatter: () => 'Quantidade: '
                }
            },
            marker: {
                show: false
            },
            theme: 'dark'
        }
    };
}

// Inicializar os gráficos
function initCharts() {
    Object.keys(VARIABLES).forEach(key => {
        const config = getSparklineConfig(VARIABLES[key].chartColor);
        const container = document.querySelector(`#chart-${key}`);
        if (container) {
            VARIABLES[key].chartInstance = new ApexCharts(container, config);
            VARIABLES[key].chartInstance.render();
        }
    });
}

// ==========================================================================
// BUSCA DE DADOS (FETCH API)
// ==========================================================================

async function fetchVariableData(key) {
    const headers = new Headers({
        'Device-Token': API_TOKEN,
        'Accept': 'application/json',
        'Content-Type': 'application/json'
    });

    try {
        const response = await fetch(VARIABLES[key].endpoint, {
            method: 'GET',
            headers: headers
        });

        if (!response.ok) {
            throw new Error(`Erro HTTP: ${response.status}`);
        }

        const data = await response.json();
        
        if (data.status && data.result) {
            return data.result;
        } else {
            throw new Error(data.message || 'Resposta inválida da API');
        }
    } catch (error) {
        console.warn(`Erro ao buscar dados de ${key}:`, error);
        throw error;
    }
}

// Formatar Timestamp
function formatTime(isoString) {
    if (!isoString) return 'Sem dados';
    const date = new Date(isoString);
    return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

// Atualizar a interface com novos valores
function updateUI(key, currentVal, historyVals, timestamp) {
    const valueEl = document.getElementById(VARIABLES[key].elementId);
    const timeEl = document.getElementById(VARIABLES[key].timeId);
    const badgeEl = document.getElementById(VARIABLES[key].badgeId);
    const trendEl = document.getElementById(VARIABLES[key].trendId);
    
    const parsedVal = Number(currentVal);

    // Efeito visual de Flash no número quando altera
    if (VARIABLES[key].lastValue !== parsedVal) {
        valueEl.classList.remove('value-update-flash');
        void valueEl.offsetWidth; // Força reflow do DOM para reiniciar animação
        valueEl.classList.add('value-update-flash');
        
        // Calcular tendência
        if (VARIABLES[key].lastValue !== null) {
            const diff = parsedVal - VARIABLES[key].lastValue;
            if (diff > 0) {
                trendEl.textContent = 'Subindo';
                badgeEl.className = `card-badge badge-${key === 'pessoas_atuais' ? 'primary' : key === 'total_entradas' ? 'success' : 'warning'} up`;
                badgeEl.querySelector('i').setAttribute('data-lucide', 'arrow-up');
            } else if (diff < 0) {
                trendEl.textContent = 'Descendo';
                badgeEl.className = `card-badge badge-${key === 'pessoas_atuais' ? 'primary' : key === 'total_entradas' ? 'success' : 'warning'} down`;
                badgeEl.querySelector('i').setAttribute('data-lucide', 'arrow-down');
            } else {
                trendEl.textContent = 'Estável';
                badgeEl.className = `card-badge`;
                badgeEl.querySelector('i').setAttribute('data-lucide', 'trending-up');
            }
            lucide.createIcons(); // Recria ícone do badge
        }
        
        VARIABLES[key].lastValue = parsedVal;
    }

    // Atualizar valor e timestamp
    valueEl.textContent = isNaN(parsedVal) ? currentVal : parsedVal.toLocaleString('pt-BR');
    timeEl.textContent = `Atualizado: ${formatTime(timestamp)}`;

    // Atualizar Gráfico (Sparkline)
    if (VARIABLES[key].chartInstance && Array.isArray(historyVals) && historyVals.length > 0) {
        VARIABLES[key].chartInstance.updateSeries([{
            data: historyVals
        }]);
    }
}

// Função central de atualização
async function refreshData() {
    setRefreshButtonState(true);
    
    // Status visual
    const statusDot = document.querySelector('.status-dot');
    const statusText = document.getElementById('api-status');

    if (isSimulationMode) {
        statusDot.className = 'status-dot online';
        statusText.textContent = 'Modo Simulação Ativo';
        simulateData();
        setRefreshButtonState(false);
        return;
    }

    statusDot.className = 'status-dot connecting';
    statusText.textContent = 'Conectando ao TagoIO...';

    let successCount = 0;

    const keys = Object.keys(VARIABLES);
    const fetchPromises = keys.map(async (key) => {
        try {
            const result = await fetchVariableData(key);
            if (result && result.length > 0) {
                // TagoIO retorna do mais novo para o mais antigo, revertemos para o gráfico cronológico
                const sortedResult = [...result].reverse();
                const latestPoint = result[0];
                const historyValues = sortedResult.map(item => {
                    const num = Number(item.value);
                    return isNaN(num) ? 0 : num;
                });
                
                updateUI(key, latestPoint.value, historyValues, latestPoint.time);
                successCount++;
            } else {
                // Caso retorne array vazio
                updateUI(key, 0, [0], new Date().toISOString());
            }
        } catch (err) {
            console.error(`Falha ao obter ${key}:`, err);
            // Mostrar estado desconectado localmente no card se falhar
            const timeEl = document.getElementById(VARIABLES[key].timeId);
            timeEl.textContent = 'Erro ao ler API';
        }
    });

    await Promise.all(fetchPromises);

    if (successCount === keys.length) {
        statusDot.className = 'status-dot online';
        statusText.textContent = 'Conectado ao TagoIO';
    } else if (successCount > 0) {
        statusDot.className = 'status-dot connecting';
        statusText.textContent = 'Conexão Parcial com TagoIO';
    } else {
        statusDot.className = 'status-dot offline';
        statusText.textContent = 'Falha de Conexão. Ativando Simulação...';
        
        // Se a API falhar completamente (ex: sem internet, CORS ou Token inválido), 
        // ativamos a simulação para manter o dashboard demonstrativo funcional.
        isSimulationMode = true;
        document.getElementById('device-token-display').textContent = 'Modo: Simulação (Fallback)';
        simulateData();
    }

    setRefreshButtonState(false);
}

// ==========================================================================
// SIMULADOR DE DADOS (FALLBACK/DEMO)
// ==========================================================================
const mockHistory = {
    pessoas_atuais: [5, 6, 8, 12, 15, 14, 16, 18, 19, 21, 22, 20, 18, 19, 20],
    total_entradas: [10, 12, 15, 20, 25, 27, 30, 34, 37, 40, 42, 42, 44, 46, 48],
    total_saidas: [5, 6, 7, 8, 10, 13, 14, 16, 18, 19, 20, 22, 26, 27, 28]
};

function simulateData() {
    const timestamp = new Date().toISOString();
    
    // Simular variação aleatória realista
    // 1. Entradas aumentam ocasionalmente
    const entDiff = Math.random() > 0.4 ? Math.floor(Math.random() * 3) : 0;
    const lastEnt = mockHistory.total_entradas[mockHistory.total_entradas.length - 1];
    const newEnt = lastEnt + entDiff;
    mockHistory.total_entradas.push(newEnt);
    if (mockHistory.total_entradas.length > 15) mockHistory.total_entradas.shift();

    // 2. Saídas aumentam ocasionalmente
    const saiDiff = Math.random() > 0.5 ? Math.floor(Math.random() * 3) : 0;
    const lastSai = mockHistory.total_saidas[mockHistory.total_saidas.length - 1];
    const newSai = lastSai + saiDiff;
    mockHistory.total_saidas.push(newSai);
    if (mockHistory.total_saidas.length > 15) mockHistory.total_saidas.shift();

    // 3. Pessoas atuais = Entradas - Saídas (garantindo que não seja negativo)
    const newPessoas = Math.max(0, newEnt - newSai);
    mockHistory.pessoas_atuais.push(newPessoas);
    if (mockHistory.pessoas_atuais.length > 15) mockHistory.pessoas_atuais.shift();

    // Atualizar UI com os dados simulados
    updateUI('pessoas_atuais', newPessoas, mockHistory.pessoas_atuais, timestamp);
    updateUI('total_entradas', newEnt, mockHistory.total_entradas, timestamp);
    updateUI('total_saidas', newSai, mockHistory.total_saidas, timestamp);
}

// ==========================================================================
// TIMER & CONTROLADORES DA PÁGINA
// ==========================================================================

function setRefreshButtonState(isLoading) {
    const button = document.getElementById('btn-refresh');
    const icon = document.getElementById('refresh-icon');
    
    if (isLoading) {
        button.disabled = true;
        icon.classList.add('spinning');
    } else {
        button.disabled = false;
        icon.classList.remove('spinning');
    }
}

function startCountdown() {
    if (timerId) clearInterval(timerId);
    
    timerCountdown = updateInterval;
    const timerSecondsEl = document.getElementById('timer-seconds');
    const timerBarEl = document.getElementById('timer-bar');
    
    timerSecondsEl.textContent = `${timerCountdown}s`;
    timerBarEl.style.width = '100%';
    timerBarEl.style.transition = 'none';
    
    // Forçar reflow para aplicar largura 100% antes de iniciar a transição
    void timerBarEl.offsetWidth;
    
    timerBarEl.style.transition = 'width 1s linear';
    
    timerId = setInterval(() => {
        timerCountdown--;
        
        if (timerCountdown < 0) {
            timerCountdown = updateInterval;
            refreshData();
        }
        
        timerSecondsEl.textContent = `${timerCountdown}s`;
        const percentage = (timerCountdown / updateInterval) * 100;
        timerBarEl.style.width = `${percentage}%`;
    }, 1000);
}

// Inicializar tudo ao carregar
document.addEventListener('DOMContentLoaded', () => {
    // Inicializar ícones do Lucide
    lucide.createIcons();
    
    // Inicializar Gráficos
    initCharts();
    
    // Buscar primeira carga de dados
    refreshData().then(() => {
        // Iniciar temporizador
        startCountdown();
    });

    // Event listener do botão de refresh
    document.getElementById('btn-refresh').addEventListener('click', () => {
        refreshData().then(() => {
            startCountdown();
        });
    });
});
