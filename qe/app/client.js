import { products, money } from './products.js';

const app = document.querySelector('#app');
const query = new URLSearchParams(location.search);
for (const flag of ['fault', 'locator']) {
  if (query.has(flag)) sessionStorage.setItem(flag, query.get(flag));
}
let authenticated = sessionStorage.getItem('authenticated') === 'true';
let cart = readCart();
let search = '';

function readCart() {
  try {
    const saved = JSON.parse(localStorage.getItem('synthetic-cart') || '{}');
    return Object.fromEntries(products.filter(product => Number.isInteger(saved?.[product.id]) && saved[product.id] >= 1 && saved[product.id] <= 10).map(product => [product.id, saved[product.id]]));
  } catch {
    return {};
  }
}

function saveCart() {
  localStorage.setItem('synthetic-cart', JSON.stringify(cart));
}

function shell(content) {
  app.innerHTML = `${authenticated ? '<nav aria-label="Shop"><button id="products-nav">Products</button><button id="cart-nav">Cart</button><button id="logout">Logout</button></nav>' : ''}${content}`;
  if (authenticated) {
    document.querySelector('#products-nav').addEventListener('click', renderProducts);
    document.querySelector('#cart-nav').addEventListener('click', renderCart);
    document.querySelector('#logout').addEventListener('click', () => {
      authenticated = false;
      sessionStorage.removeItem('authenticated');
      cart = {};
      search = '';
      localStorage.removeItem('synthetic-cart');
      renderLogin();
    });
  }
}

function renderLogin() {
  shell('<h2>Login</h2><form id="login-form" novalidate><label>Email <input name="email" type="email" autocomplete="username"></label><label>Password <input name="password" type="password" autocomplete="current-password"></label><button type="submit">Login</button><p role="alert" id="login-error"></p></form>');
  document.querySelector('#login-form').addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = data.get('email').trim();
    const password = data.get('password');
    if (!email || !password) {
      document.querySelector('#login-error').textContent = 'Email and password are required.';
    } else if (email !== 'demo@example.test' || password !== 'DemoOnly!123') {
      document.querySelector('#login-error').textContent = 'Invalid email or password.';
    } else {
      authenticated = true;
      sessionStorage.setItem('authenticated', 'true');
      renderProducts();
    }
  });
}

function renderProducts() {
  const searchId = sessionStorage.getItem('locator') === 'renamed-search' ? 'catalog-search' : 'search-input';
  shell(`<h2>Products</h2><label>Search products <input type="text" id="search" data-testid="${searchId}"></label><p role="status" id="catalog-status"></p><p role="alert" id="catalog-error"></p><section id="catalog" aria-label="Product catalog"></section>`);
  const input = document.querySelector('#search');
  input.value = search;
  input.addEventListener('input', () => {
    search = input.value;
    renderCards();
  });
  renderCards();
}

function renderCards() {
  const visible = products.filter(product => product.name.toLowerCase().includes(search.trim().toLowerCase()));
  const catalog = document.querySelector('#catalog');
  catalog.innerHTML = visible.map(product => `<article data-testid="product-${product.id}"><h3>${product.name}</h3><p>${money(product.cents)}</p><button data-add="${product.id}">Add to cart</button></article>`).join('');
  document.querySelector('#catalog-status').textContent = visible.length ? `${visible.length} products found.` : 'No products found.';
  document.querySelector('#catalog-error').textContent = '';
  for (const button of catalog.querySelectorAll('[data-add]')) {
    button.addEventListener('click', () => {
      const product = products.find(item => item.id === button.dataset.add);
      if ((cart[product.id] || 0) >= 10) {
        document.querySelector('#catalog-error').textContent = 'Maximum quantity is 10 per product.';
        return;
      }
      cart[product.id] = (cart[product.id] || 0) + 1;
      saveCart();
      document.querySelector('#catalog-status').textContent = `${product.name} added to cart.`;
    });
  }
}

function renderCart() {
  const items = products.filter(product => cart[product.id]);
  const total = items.reduce((sum, product) => sum + product.cents * cart[product.id], 0);
  const displayedTotal = total + (items.length && sessionStorage.getItem('fault') === 'wrong-total' ? 100 : 0);
  shell(`<h2>Your cart</h2><p role="alert" id="cart-error"></p>${items.length ? items.map(product => `<article class="cart-row" data-testid="cart-${product.id}"><h3>${product.name}</h3><p>Unit price: ${money(product.cents)}</p><label>Quantity for ${product.name} <input type="number" min="1" max="10" step="1" value="${cart[product.id]}" data-quantity="${product.id}"></label><p data-testid="line-total">${money(product.cents * cart[product.id])}</p><button data-remove="${product.id}" aria-label="Remove ${product.name}">Remove</button></article>`).join('') : '<p>Your cart is empty.</p>'}<p>Total: <strong data-testid="cart-total">${money(displayedTotal)}</strong></p>`);
  for (const input of document.querySelectorAll('[data-quantity]')) {
    input.addEventListener('change', () => {
      const quantity = Number(input.value);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
        input.setAttribute('aria-invalid', 'true');
        document.querySelector('#cart-error').textContent = 'Quantity must be a whole number from 1 to 10.';
        return;
      }
      cart[input.dataset.quantity] = quantity;
      saveCart();
      renderCart();
    });
  }
  for (const button of document.querySelectorAll('[data-remove]')) {
    button.addEventListener('click', () => {
      delete cart[button.dataset.remove];
      saveCart();
      renderCart();
    });
  }
}

if (authenticated) renderProducts();
else renderLogin();
