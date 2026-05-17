import { auth } from './firebase-config.js';
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

// App Protection
onAuthStateChanged(auth, (user) => {
    if (!user) {
        // Not logged in, redirect to auth
        window.location.href = 'auth.html';
    }
});

// Setup Sign Out Button
document.addEventListener('DOMContentLoaded', () => {
    const signOutBtn = document.getElementById('sign-out-btn');
    if (signOutBtn) {
        signOutBtn.addEventListener('click', () => {
            signOut(auth).then(() => {
                window.location.href = 'index.html';
            });
        });
    }
});

// State management
        const state = {
            meta: {},
            items: [{ id: Date.now(), desc: '', hsn: '', qty: 0, uom: 'PCS', rate: 0 }],
            adjustments: { discount: 0, cartage: 0, sgst: 9, cgst: 9, igst: 0 }
        };

        // DOM Elements
        const editorPanel = document.querySelector('.editor-panel');
        const itemsList = document.getElementById('editor-items-list');
        const previewItemsBody = document.getElementById('preview-items-body');

        // Initialization
        function init() {
            document.getElementById('date-input').valueAsDate = new Date();
            renderEditor();
            attachEventListeners();
            syncAll();
        }

        function attachEventListeners() {
            // Event delegation for all inputs in the editor panel
            editorPanel.addEventListener('input', (e) => {
                const el = e.target;

                // Handle Meta Fields (data-sync)
                if (el.dataset.sync) {
                    const field = el.dataset.sync;
                    state.meta[field] = el.value;
                    const previewEl = document.getElementById('view-' + field);
                    if (previewEl) {
                        if (field === 'terms') {
                            // Split by newline, filter empty lines, escape HTML to be safe, then wrap in <li>
                            previewEl.innerHTML = el.value.split('\n')
                                .filter(l => l.trim())
                                .map(line => {
                                    const li = document.createElement('li');
                                    li.textContent = line;
                                    return li.outerHTML;
                                })
                                .join('');
                        } else {
                            previewEl.textContent = el.value;
                        }
                    }

                    // Special case for footer name which mirrors seller name
                    if (field === 'seller-name') {
                        const footerName = document.getElementById('view-seller-name-footer');
                        if (footerName) footerName.textContent = el.value;
                    }
                }

                // Handle Adjustments
                if (el.id.endsWith('-val')) {
                    const key = el.id.replace('-val', '').replace('-rate', '');
                    state.adjustments[key] = parseFloat(el.value) || 0;
                }

                calculateAndSync();
            });
        }

        function addItemRow() {
            state.items.push({ id: Date.now(), desc: '', hsn: '', qty: 0, uom: 'PCS', rate: 0 });
            renderEditor();
            calculateAndSync();
        }

        function removeItem(id) {
            if (state.items.length <= 1) return;
            state.items = state.items.filter(item => item.id !== id);
            renderEditor();
            calculateAndSync();
        }

        function updateItem(id, field, value) {
            const item = state.items.find(i => i.id === id);
            if (item) {
                item[field] = value;
                calculateAndSync();
            }
        }

        function renderEditor() {
            // Use a document fragment for better performance if rows were numerous
            itemsList.innerHTML = '';
            state.items.forEach((item, index) => {
                const row = document.createElement('div');
                row.className = 'item-row';
                row.innerHTML = `
                <div class="input-group">
                    <input type="text" placeholder="Description" value="${item.desc}" oninput="updateItem(${item.id}, 'desc', this.value)">
                </div>
                <div class="input-group">
                    <input type="text" placeholder="HSN" value="${item.hsn}" oninput="updateItem(${item.id}, 'hsn', this.value)">
                </div>
                <div class="input-group">
                    <input type="number" placeholder="Qty" value="${item.qty}" oninput="updateItem(${item.id}, 'qty', parseFloat(this.value)||0)">
                </div>
                <div class="input-group">
                    <input type="number" placeholder="Rate" value="${item.rate}" oninput="updateItem(${item.id}, 'rate', parseFloat(this.value)||0)">
                </div>
                <button class="btn-remove" title="Remove Item" onclick="removeItem(${item.id})">×</button>
            `;
                itemsList.appendChild(row);
            });
        }

        function calculateAndSync() {
            let subTotal = 0;

            // Sync Preview Items Body
            previewItemsBody.innerHTML = '';
            state.items.forEach((item, i) => {
                const rowTotal = item.qty * item.rate;
                subTotal += rowTotal;

                const tr = document.createElement('tr');
                tr.innerHTML = `
                <td>${i + 1}</td>
                <td class="text-left">${item.desc || '<span style="color:#ccc">...</span>'}</td>
                <td>${item.hsn}</td>
                <td>${item.qty}</td>
                <td>${item.uom}</td>
                <td>${item.rate.toFixed(2)}</td>
                <td>${rowTotal.toFixed(2)}</td>
            `;
                previewItemsBody.appendChild(tr);
            });

            // Add padding rows for visual consistency
            for (let i = state.items.length; i < 6; i++) {
                const tr = document.createElement('tr');
                tr.innerHTML = '<td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td>';
                previewItemsBody.appendChild(tr);
            }

            // Totals logic
            const adj = state.adjustments;
            const taxableAmt = subTotal - adj.discount + adj.cartage;

            const sgstAmt = taxableAmt * (adj.sgst / 100);
            const cgstAmt = taxableAmt * (adj.cgst / 100);
            const igstAmt = taxableAmt * (adj.igst / 100);
            const grandTotal = Math.round(taxableAmt + sgstAmt + cgstAmt + igstAmt);

            // Batch DOM updates
            updateElement('view-sale-value', subTotal.toFixed(2));
            updateElement('view-discount-amt', adj.discount.toFixed(2));
            updateElement('view-cartage-amt', adj.cartage.toFixed(2));
            updateElement('view-taxable-amt', taxableAmt.toFixed(2));

            updateElement('view-sgst-rate', adj.sgst);
            updateElement('view-sgst-amt', sgstAmt.toFixed(2));
            updateElement('view-cgst-rate', adj.cgst);
            updateElement('view-cgst-amt', cgstAmt.toFixed(2));
            updateElement('view-igst-rate', adj.igst);
            updateElement('view-igst-amt', igstAmt.toFixed(2));

            updateElement('view-grand-total', grandTotal.toFixed(2));
            updateElement('view-amount-words', numberToWords(grandTotal) + " Only");
        }

        function updateElement(id, value) {
            const el = document.getElementById(id);
            if (el) el.textContent = value;
        }

        function syncAll() {
            // Trigger sync for all fields with data-sync
            document.querySelectorAll('[data-sync]').forEach(el => {
                const event = new Event('input', { bubbles: true });
                el.dispatchEvent(event);
            });
            calculateAndSync();
        }

        function numberToWords(num) {
            if (num === 0) return "Zero";
            const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
            const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

            if ((num = num.toString()).length > 9) return 'Overflow';
            let n = ('000000000' + num).substr(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
            if (!n) return '';
            let str = '';
            str += (n[1] != 0) ? (a[Number(n[1])] || b[n[1][0]] + ' ' + a[n[1][1]]) + 'Crore ' : '';
            str += (n[2] != 0) ? (a[Number(n[2])] || b[n[2][0]] + ' ' + a[n[2][1]]) + 'Lakh ' : '';
            str += (n[3] != 0) ? (a[Number(n[3])] || b[n[3][0]] + ' ' + a[n[3][1]]) + 'Thousand ' : '';
            str += (n[4] != 0) ? (a[Number(n[4])] || b[n[4][0]] + ' ' + a[n[4][1]]) + 'Hundred ' : '';
            str += (n[5] != 0) ? ((str != '') ? 'and ' : '') + (a[Number(n[5])] || b[n[5][0]] + ' ' + a[n[5][1]]) : '';
            return str.trim();
        }

        function resetForm() {
            if (confirm('This will clear all entries. Continue?')) {
                window.location.reload();
            }
        }

        // Expose functions to window for inline HTML handlers
        window.addItemRow = addItemRow;
        window.removeItem = removeItem;
        window.updateItem = updateItem;
        window.resetForm = resetForm;

        // Launch!
        init();
