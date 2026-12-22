const base = 'https://graceapi.abrdns.com';
const get = id => document.getElementById(id);
const key = get('key');
const status = get('status');
const detail = get('detail');
const submit = get('submit');
const format = value => value == null ? '—' : new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 3}).format(value);
let activeRequest;
function number(...values) {
  for (const value of values) {
    if (value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))) return Number(value);
  }
  return null;
}
function reset() {
  for (const id of ['remaining','used','total','budget']) get(id).textContent = '—';
  get('bar').style.width = '0%';
  get('models').textContent = '';
}
function render(info) {
  const max = number(info.max_budget, info.budget);
  const spend = number(info.spend, info.total_spend);
  const left = number(info.remaining_budget, info.remaining_balance, max !== null && spend !== null ? max-spend : null);
  const alias = String(info.key_alias || info.metadata?.key_alias || '').match(/(\d+)kk/i);
  const scale = number(info.metadata?.display_scale, info.display_scale) || (alias && max > 0 && Number(alias[1]) > max ? Number(alias[1])/max : 1);
  const total = number(info.max_tokens, info.token_limit, info.metadata?.max_tokens, max === null ? null : Math.round(max*scale*5000000));
  const used = number(info.total_tokens, info.tokens_used, info.used_tokens, info.metadata?.tokens_used, spend === null ? null : Math.round(spend*scale*5000000));
  const remaining = number(info.remaining_tokens, info.metadata?.remaining_tokens, left === null ? null : Math.max(0, Math.round(left*scale*5000000)), total !== null && used !== null ? Math.max(0,total-used) : null);
  get('remaining').textContent = format(remaining);
  get('used').textContent = format(used);
  get('total').textContent = format(total);
  get('budget').textContent = format(left === null ? null : left*scale);
  if (total > 0 && remaining !== null) get('bar').style.width = Math.min(100, Math.max(0,remaining/total*100))+'%';
  const expiry = info.expires || info.expires_at || info.expiry;
  const expired = expiry && new Date(typeof expiry === 'number' && expiry < 1e12 ? expiry*1000 : expiry).getTime() < Date.now();
  const blocked = info.blocked === true || info.blocked === 'true' || expired || remaining === 0 || (left !== null && left <= 0);
  status.textContent = blocked ? 'Доступ ограничен' : 'Ключ действителен ✓';
  detail.textContent = remaining === null ? 'API не предоставил данные об остатке токенов.' : 'Баланс получен от API. Токены, рассчитанные по бюджету, являются оценкой.';
  const models = Array.isArray(info.models) ? info.models.map(item => typeof item === 'string' ? item : item?.id).filter(Boolean) : [];
  get('models').textContent = models.length ? 'Модели: '+models.join(', ') : '';
}
async function request(path, token, signal) {
  const response = await fetch(base+path, {headers:{Authorization:'Bearer '+token, Accept:'application/json'},cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal});
  if (!response.ok) throw Object.assign(new Error('Ошибка API'), {status:response.status});
  return response.json();
}
get('form').addEventListener('submit',async event => {
  event.preventDefault();
  const token = key.value.trim();
  if (!token) return;
  activeRequest?.abort();
  const controller = new AbortController();
  activeRequest = controller;
  const timeout = setTimeout(()=>controller.abort(),16000);
  reset();
  submit.disabled = true;
  status.textContent = 'Проверяем…';
  detail.textContent = 'Запрашиваем баланс у API.';
  try {
    let data;
    try {
      data = await request('/key/info', token, controller.signal);
      if (activeRequest !== controller) return;
      render(data.info || data);
    } catch (error) {
      if (controller.signal.aborted || error.status === 401 || error.status === 402 || error.status === 429) throw error;
      data = await request('/v1/models',token,controller.signal);
      if (activeRequest !== controller) return;
      render({models:data.data || data.models});
      detail.textContent = 'Ключ прошёл проверку моделей. Баланс недоступен через API.';
    }
  } catch (error) {
    if (activeRequest !== controller) return;
    status.textContent = error.status === 401 ? 'Недействительный ключ' : error.status === 402 ? 'Лимит исчерпан' : 'Не удалось проверить';
    detail.textContent = error.status === 401 ? 'Проверь правильность ключа.' : error.status === 429 ? 'API ограничил запрос. Повтори позже.' : error.status === 402 ? 'Проверь баланс в магазине.' : 'API недоступен или запрос завершился с ошибкой. Попробуй снова.';
  } finally {
    clearTimeout(timeout);
    if(activeRequest === controller) submit.disabled = false;
  }
});
get('show').onclick = () => { const show = key.type === 'password'; key.type = show ? 'text' : 'password'; get('show').textContent = show ? 'Скрыть' : 'Показать'; };
get('paste').onclick = async () => { try { key.value = (await navigator.clipboard.readText()).trim(); key.dispatchEvent(new Event('input')); } catch {key.focus();} };
key.addEventListener('input', () => {activeRequest?.abort(); activeRequest = null; submit.disabled = false; reset(); status.textContent = 'Ожидание проверки'; detail.textContent = 'Результаты появятся после проверки.';});
get('copy').onclick = async () => {try {await navigator.clipboard.writeText(base+'/v1'); get('copy').textContent='Скопировано'; setTimeout(()=>get('copy').textContent='Копировать',1800);} catch {get('copy').textContent='Выдели адрес вручную';}};
