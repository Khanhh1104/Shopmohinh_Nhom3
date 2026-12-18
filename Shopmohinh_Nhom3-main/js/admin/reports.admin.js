let monthlyRevenueChart = null;
let categoryRevenueChart = null;

function getOrdersForReport() {
  if (typeof getOrders === 'function') return getOrders();
  try {
    return JSON.parse(localStorage.getItem('orders')) || [];
  } catch {
    return [];
  }
}

function monthKey(ts) {
  const d = new Date(ts);
  if (isNaN(d.getTime())) return 'Khác';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function findProductCategory(item) {
  if (item?.category) return String(item.category);
  const products = window.AppState?.products || [];
  const found = products.find((p) => String(p.id) === String(item?.id) || String(p.name) === String(item?.name));
  return found?.category || 'Khác';
}

function destroyReportCharts() {
  if (monthlyRevenueChart) {
    monthlyRevenueChart.destroy();
    monthlyRevenueChart = null;
  }
  if (categoryRevenueChart) {
    categoryRevenueChart.destroy();
    categoryRevenueChart = null;
  }
}

function renderReportCharts(monthRowsAsc, catRows) {
  if (typeof Chart === 'undefined') {
    // Fallback nếu không có mạng để tải Chart.js
    const mCanvas = document.getElementById('chart-monthly-revenue');
    if (mCanvas && mCanvas.parentElement) {
      const maxRev = Math.max(...monthRowsAsc.map(([, v]) => v.revenue), 1);
      mCanvas.parentElement.innerHTML = monthRowsAsc.map(([k, v]) => {
        const pct = Math.max(4, Math.round((v.revenue / maxRev) * 100));
        return `<div style="margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; font-size:13px; margin-bottom:4px;">
            <strong>${escapeHTML(k)}</strong><span>${v.revenue.toLocaleString('vi-VN')} ₫ (${v.orders} đơn)</span>
          </div>
          <div style="background:#e2e8f0; border-radius:6px; height:14px; overflow:hidden;">
            <div style="background:#0082e6; width:${pct}%; height:100%; border-radius:6px;"></div>
          </div>
        </div>`;
      }).join('');
    }
    return;
  }

  destroyReportCharts();

  const mCtx = document.getElementById('chart-monthly-revenue');
  if (mCtx) {
    monthlyRevenueChart = new Chart(mCtx, {
      type: 'bar',
      data: {
        labels: monthRowsAsc.map(([k]) => k),
        datasets: [{
          label: 'Doanh thu (₫)',
          data: monthRowsAsc.map(([, v]) => v.revenue),
          backgroundColor: 'rgba(0, 130, 230, 0.82)',
          borderColor: '#0082e6',
          borderWidth: 1,
          borderRadius: 6,
          maxBarThickness: 56,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `${Number(ctx.raw || 0).toLocaleString('vi-VN')} ₫`,
            },
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: {
              callback: (val) => {
                const n = Number(val) || 0;
                if (n >= 1000000) return `${(n / 1000000).toFixed(1)}tr`;
                if (n >= 1000) return `${Math.round(n / 1000)}k`;
                return n;
              },
            },
          },
        },
      },
    });
  }

  const cCtx = document.getElementById('chart-category-revenue');
  if (cCtx && catRows.length > 0) {
    const palette = ['#0082e6', '#0f766e', '#f59e0b', '#ef4444', '#6366f1', '#64748b'];
    categoryRevenueChart = new Chart(cCtx, {
      type: 'doughnut',
      data: {
        labels: catRows.map(([k]) => k),
        datasets: [{
          data: catRows.map(([, v]) => v),
          backgroundColor: catRows.map((_, idx) => palette[idx % palette.length]),
          borderWidth: 2,
          borderColor: '#fff',
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom' },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.label}: ${Number(ctx.raw || 0).toLocaleString('vi-VN')} ₫`,
            },
          },
        },
      },
    });
  }
}

function renderAdminReports() {
  const wrap = document.getElementById('admin-reports-content');
  if (!wrap) return;

  const orders = getOrdersForReport().filter((o) => o.status === 'delivered');
  if (orders.length === 0) {
    destroyReportCharts();
    wrap.innerHTML = `<p class="admin-hint">Chưa có đơn <strong>Đã giao</strong> để thống kê doanh thu.</p>`;
    return;
  }

  const byMonth = new Map();
  const byCategory = new Map();
  const byProduct = new Map();
  let totalOrders = 0;
  let totalItems = 0;
  let totalRevenue = 0;

  orders.forEach((o) => {
    const key = monthKey(o.createdAt);
    if (!byMonth.has(key)) byMonth.set(key, { revenue: 0, orders: 0, items: 0 });
    const agg = byMonth.get(key);
    const rev = Number(o.totals?.total) || 0;
    const itemCount = (o.items || []).reduce((s, it) => s + (Number(it.quantity) || 0), 0);
    agg.revenue += rev;
    agg.orders += 1;
    agg.items += itemCount;
    totalRevenue += rev;
    totalOrders += 1;
    totalItems += itemCount;

    (o.items || []).forEach((it) => {
      const name = it.name || ('SP #' + it.id);
      const qty = Number(it.quantity) || 0;
      const itemRev = (Number(it.price) || 0) * qty;
      if (!byProduct.has(name)) byProduct.set(name, { qty: 0, rev: 0 });
      const pAgg = byProduct.get(name);
      pAgg.qty += qty;
      pAgg.rev += itemRev;

      const cat = findProductCategory(it);
      byCategory.set(cat, (byCategory.get(cat) || 0) + itemRev);
    });
  });

  const avgOrder = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
  const rowsDesc = [...byMonth.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  const rowsAsc = [...byMonth.entries()].sort((a, b) => (a[0] > b[0] ? 1 : -1));
  const catRows = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
  const prodRows = [...byProduct.entries()].sort((a, b) => b[1].rev - a[1].rev);

  let html = `
    <div class="report-kpis">
      <div class="kpi-box">
        <div class="kpi-label">Tổng doanh thu</div>
        <div class="kpi-value is-primary">${totalRevenue.toLocaleString('vi-VN')} ₫</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Đơn đã giao</div>
        <div class="kpi-value">${totalOrders}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Sản phẩm đã bán</div>
        <div class="kpi-value">${totalItems}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Trung bình / đơn</div>
        <div class="kpi-value">${avgOrder.toLocaleString('vi-VN')} ₫</div>
      </div>
    </div>

    <div class="report-charts">
      <div class="chart-panel">
        <h3>📈 Biểu đồ doanh thu theo tháng</h3>
        <div class="chart-wrap"><canvas id="chart-monthly-revenue"></canvas></div>
      </div>
      <div class="chart-panel">
        <h3>🧩 Tỷ trọng theo dòng Gundam</h3>
        <div class="chart-wrap"><canvas id="chart-category-revenue"></canvas></div>
      </div>
    </div>

    <h3 style="margin:6px 0 8px; color:#0f172a;">Chi tiết doanh thu theo tháng</h3>
    <div style="overflow:auto">
      <table style="width:100%; border-collapse:collapse; margin-top:6px; font-size:14px;">
        <tr style="background:#f1f1f1; text-align:left">
          <th style="padding:10px; border:1px solid #ddd">Tháng</th>
          <th style="padding:10px; border:1px solid #ddd">Số đơn</th>
          <th style="padding:10px; border:1px solid #ddd">Số lượng bán</th>
          <th style="padding:10px; border:1px solid #ddd">Doanh thu</th>
        </tr>`;

  rowsDesc.forEach(([k, v]) => {
    html += `
      <tr>
        <td style="padding:10px; border:1px solid #ddd"><strong>${escapeHTML(k)}</strong></td>
        <td style="padding:10px; border:1px solid #ddd">${v.orders}</td>
        <td style="padding:10px; border:1px solid #ddd">${v.items}</td>
        <td style="padding:10px; border:1px solid #ddd; color:var(--primary); font-weight:800">${v.revenue.toLocaleString('vi-VN')} ₫</td>
      </tr>`;
  });

  html += `
      <tr style="background:#f8fafc; font-weight:800;">
        <td style="padding:10px; border:1px solid #ddd">TỔNG CỘNG</td>
        <td style="padding:10px; border:1px solid #ddd">${totalOrders}</td>
        <td style="padding:10px; border:1px solid #ddd">${totalItems}</td>
        <td style="padding:10px; border:1px solid #ddd; color:var(--primary);">${totalRevenue.toLocaleString('vi-VN')} ₫</td>
      </tr>
    </table></div>`;

  if (prodRows.length > 0) {
    html += `<h3 style="margin:22px 0 8px; color:#0f172a;">Sản phẩm đã hoàn tất (Đã giao)</h3>
    <div style="overflow:auto">
      <table style="width:100%; border-collapse:collapse; font-size:14px;">
        <tr style="background:#f1f1f1; text-align:left">
          <th style="padding:10px; border:1px solid #ddd">Tên sản phẩm</th>
          <th style="padding:10px; border:1px solid #ddd">Số lượng đã bán</th>
          <th style="padding:10px; border:1px solid #ddd">Doanh thu</th>
        </tr>`;
    prodRows.forEach(([name, v]) => {
      html += `
        <tr>
          <td style="padding:10px; border:1px solid #ddd"><strong>${escapeHTML(name)}</strong></td>
          <td style="padding:10px; border:1px solid #ddd">${v.qty}</td>
          <td style="padding:10px; border:1px solid #ddd; color:var(--primary); font-weight:700">${v.rev.toLocaleString('vi-VN')} ₫</td>
        </tr>`;
    });
    html += `</table></div>`;
  }

  wrap.innerHTML = html;
  renderReportCharts(rowsAsc, catRows);
}

window.renderAdminReports = renderAdminReports;

function exportReportsCSV() {
  const orders = getOrdersForReport().filter((o) => o.status === 'delivered');
  if (!orders.length) return showToast('Chưa có đơn Đã giao để xuất báo cáo.', 'error');
  const byMonth = new Map();
  orders.forEach((o) => {
    const key = monthKey(o.createdAt);
    if (!byMonth.has(key)) byMonth.set(key, { revenue: 0, orders: 0, items: 0 });
    const agg = byMonth.get(key);
    agg.revenue += Number(o.totals?.total) || 0;
    agg.orders += 1;
    agg.items += (o.items || []).reduce((s, it) => s + (Number(it.quantity) || 0), 0);
  });
  const rows = [['Thang', 'So don', 'So luong ban', 'Doanh thu (VND)']];
  [...byMonth.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).forEach(([k, v]) => {
    rows.push([k, v.orders, v.items, v.revenue]);
  });
  const csv = '\uFEFF' + rows.map(r => r.join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `bao-cao-doanh-thu-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('Đã xuất file CSV báo cáo doanh thu!', 'success');
}
window.exportReportsCSV = exportReportsCSV;
