'use strict';

const StudentsPage = (() => {

  let state = {
    page: 1, limit: 15,
    search: '', status: '', department_id: '',
    sort: 'last_name', dir: 'ASC',
  };
  let departments = [];

  // ── Render page shell ────────────────────────────────────────────────────
  const render = async () => {
    document.getElementById('topbarTitle').textContent = 'Students';

    const actionsEl = document.getElementById('topbarActions');
    actionsEl.innerHTML = `<button class="btn btn-primary" id="btnAddStudent">+ Add Student</button>`;
    actionsEl.querySelector('#btnAddStudent').addEventListener('click', () => openForm());

    document.getElementById('content').innerHTML = `
      <div class="anim-fade-up">
        <div class="section-header">
          <div><div class="section-eyebrow">Records</div><h1>Students</h1></div>
        </div>
        <div class="filter-bar">
          <div class="search-wrap">
            <span class="search-icon">⌕</span>
            <input class="form-control search-input" id="searchInput" placeholder="Search name, ID, or email…" value="${Utils.escHtml(state.search)}" />
          </div>
          <select class="form-control" id="statusFilter" style="width:auto">
            <option value="">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
            <option value="Graduated">Graduated</option>
            <option value="Suspended">Suspended</option>
          </select>
          <select class="form-control" id="deptFilter" style="width:auto">
            <option value="">All Departments</option>
          </select>
          <button class="btn btn-outline" id="btnReset">Reset</button>
        </div>
        <div id="tableWrap"></div>
      </div>`;

    // Load departments for filter dropdown
    try {
      departments = (await API.departments.list()).data;
      const deptSelect = document.getElementById('deptFilter');
      departments.forEach(d => {
        deptSelect.insertAdjacentHTML('beforeend',
          `<option value="${d.id}">${Utils.escHtml(d.name)}</option>`);
      });
      if (state.department_id) deptSelect.value = state.department_id;
    } catch(_) {}

    // Restore filter state
    document.getElementById('statusFilter').value = state.status;

    bindFilters();
    await loadTable();
  };

  // ── Bind filter events ───────────────────────────────────────────────────
  const bindFilters = () => {
    const search = Utils.debounce((val) => { state.search = val; state.page = 1; loadTable(); }, 350);
    document.getElementById('searchInput').addEventListener('input', e => search(e.target.value));

    document.getElementById('statusFilter').addEventListener('change', e => {
      state.status = e.target.value; state.page = 1; loadTable();
    });
    document.getElementById('deptFilter').addEventListener('change', e => {
      state.department_id = e.target.value; state.page = 1; loadTable();
    });
    document.getElementById('btnReset').addEventListener('click', () => {
      state = { ...state, search: '', status: '', department_id: '', page: 1 };
      document.getElementById('searchInput').value = '';
      document.getElementById('statusFilter').value = '';
      document.getElementById('deptFilter').value = '';
      loadTable();
    });
  };

  // ── Load & render table ──────────────────────────────────────────────────
  const loadTable = async () => {
    const wrap = document.getElementById('tableWrap');
    wrap.innerHTML = `<div class="spinner-wrap"><div class="spinner"></div></div>`;

    try {
      const res = await API.students.list({
        search:        state.search,
        status:        state.status,
        department_id: state.department_id,
        sort:          state.sort,
        dir:           state.dir,
        page:          state.page,
        limit:         state.limit,
      });

      wrap.innerHTML = buildTable(res.data) + Utils.paginator(res, (p) => { state.page = p; loadTable(); });
      bindTableEvents(wrap);
      Utils.bindPaginator(wrap, (p) => { state.page = p; loadTable(); });
    } catch (err) {
      wrap.innerHTML = `<div class="table-empty"><p style="color:var(--red)">${Utils.escHtml(err.message)}</p></div>`;
    }
  };

  const buildTable = (rows) => {
    const cols = [
      { key: 'student_id', label: 'Student ID' },
      { key: 'last_name',  label: 'Name' },
      { key: 'email',      label: 'Email' },
      { key: 'department_id', label: 'Department' },
      { key: 'enrollment_year', label: 'Year' },
      { key: 'gpa',        label: 'GPA' },
      { key: 'status',     label: 'Status' },
    ];

    const headers = cols.map(c => {
      const isSorted = state.sort === c.key;
      const nextDir  = isSorted && state.dir === 'ASC' ? 'DESC' : 'ASC';
      return `<th class="sortable ${isSorted ? `sorted-${state.dir.toLowerCase()}` : ''}"
                  data-sort="${c.key}" data-dir="${nextDir}">
                ${c.label}<span class="sort-arrow"></span>
              </th>`;
    }).join('') + '<th>Actions</th>';

    if (!rows.length) {
      return `<div class="table-wrap"><div class="table-empty"><div class="empty-icon">◉</div><p>No students found</p></div></div>`;
    }

    const bodyRows = rows.map(s => `
      <tr>
        <td class="text-mono" style="font-size:0.78rem;color:var(--ink-4)">${Utils.escHtml(s.student_id)}</td>
        <td>
          <strong>${Utils.escHtml(s.last_name)}</strong>, ${Utils.escHtml(s.first_name)}
          ${s.department_name ? `<div style="font-size:0.72rem;color:var(--ink-4);margin-top:1px">${Utils.escHtml(s.department_code)}</div>` : ''}
        </td>
        <td style="font-size:0.82rem">${Utils.escHtml(s.email)}</td>
        <td style="font-size:0.82rem">${Utils.escHtml(s.department_name || '—')}</td>
        <td class="text-mono" style="text-align:center">${s.enrollment_year || '—'}</td>
        <td style="text-align:center">${Utils.gpa(s.gpa)}</td>
        <td>${Utils.statusBadge(s.status)}</td>
        <td class="col-actions">
          <button class="btn btn-sm btn-outline btn-view" data-id="${s.id}" title="View">View</button>
          <button class="btn btn-sm btn-outline btn-edit" data-id="${s.id}" title="Edit">Edit</button>
          <button class="btn btn-sm btn-danger btn-del"  data-id="${s.id}" data-name="${Utils.escHtml(s.first_name + ' ' + s.last_name)}" title="Delete">Del</button>
        </td>
      </tr>`).join('');

    return `<div class="table-wrap"><table class="data-table">
      <thead><tr>${headers}</tr></thead>
      <tbody>${bodyRows}</tbody>
    </table>`;
  };

  const bindTableEvents = (wrap) => {
    // Sort
    wrap.querySelectorAll('th[data-sort]').forEach(th => {
      th.addEventListener('click', () => {
        state.sort = th.dataset.sort;
        state.dir  = th.dataset.dir;
        state.page = 1;
        loadTable();
      });
    });
    // View
    wrap.querySelectorAll('.btn-view').forEach(btn =>
      btn.addEventListener('click', () => openDetail(btn.dataset.id)));
    // Edit
    wrap.querySelectorAll('.btn-edit').forEach(btn =>
      btn.addEventListener('click', () => openForm(btn.dataset.id)));
    // Delete
    wrap.querySelectorAll('.btn-del').forEach(btn =>
      btn.addEventListener('click', () => confirmDelete(btn.dataset.id, btn.dataset.name)));
  };

  // ── Detail modal ─────────────────────────────────────────────────────────
  const openDetail = async (id) => {
    Modal.open({ heading: 'Loading…', content: `<div class="spinner-wrap"><div class="spinner"></div></div>`, actions: [], wide: true });
    try {
      const { data: s } = await API.students.get(id);
      const enrollHtml = s.enrollments?.length
        ? `<table class="data-table" style="margin-top:0">
            <thead><tr><th>Code</th><th>Course</th><th>Semester</th><th>Grade</th><th>Status</th></tr></thead>
            <tbody>
              ${s.enrollments.map(e => `
                <tr>
                  <td class="text-mono" style="font-size:0.75rem">${Utils.escHtml(e.course_code)}</td>
                  <td>${Utils.escHtml(e.course_title)}</td>
                  <td>${Utils.escHtml(e.semester)} ${e.year}</td>
                  <td class="text-mono">${e.letter_grade || (e.grade ?? '—')}</td>
                  <td>${Utils.statusBadge(e.status)}</td>
                </tr>`).join('')}
            </tbody>
          </table>`
        : '<p class="text-muted" style="font-size:0.85rem">No enrollments on record.</p>';

      Modal.open({
        heading: `${Utils.escHtml(s.first_name)} ${Utils.escHtml(s.last_name)}`,
        wide: true,
        content: `
          <div style="margin-bottom:var(--space-md)">
            <span class="text-mono text-muted" style="font-size:0.75rem">${Utils.escHtml(s.student_id)}</span>
            &nbsp;${Utils.statusBadge(s.status)}&nbsp;${Utils.gpa(s.gpa)}
          </div>
          <div class="detail-grid">
            <div class="detail-item"><label>Email</label><div class="val">${Utils.escHtml(s.email)}</div></div>
            <div class="detail-item"><label>Phone</label><div class="val">${Utils.escHtml(s.phone || '—')}</div></div>
            <div class="detail-item"><label>Date of Birth</label><div class="val">${Utils.formatDate(s.date_of_birth)}</div></div>
            <div class="detail-item"><label>Gender</label><div class="val">${Utils.escHtml(s.gender)}</div></div>
            <div class="detail-item"><label>Department</label><div class="val">${Utils.escHtml(s.department_name || '—')}</div></div>
            <div class="detail-item"><label>Enrollment Year</label><div class="val">${s.enrollment_year || '—'}</div></div>
            <hr class="detail-divider" />
            <div class="detail-item"><label>Address</label><div class="val">${Utils.escHtml([s.address, s.city, s.state, s.postal_code].filter(Boolean).join(', ') || '—')}</div></div>
            <div class="detail-item"><label>Member Since</label><div class="val">${Utils.formatDate(s.created_at)}</div></div>
          </div>
          <hr style="margin:var(--space-lg) 0;border:none;border-top:1px solid var(--rule-light)">
          <h4 style="margin-bottom:var(--space-md)">Enrollments</h4>
          <div class="table-wrap">${enrollHtml}</div>`,
        actions: [
          { label: 'Edit Student', cls: 'btn-primary', onClick: () => { Modal.close(); openForm(id); } },
          { label: 'Close', cls: 'btn-outline', onClick: Modal.close },
        ],
      });
    } catch(err) {
      Modal.close();
      Toast.error('Failed to load student details');
    }
  };

  // ── Add/Edit form ─────────────────────────────────────────────────────────
  const openForm = async (id = null) => {
    const isEdit = !!id;
    let student = null;

    if (isEdit) {
      try { ({ data: student } = await API.students.get(id)); }
      catch { Toast.error('Failed to load student'); return; }
    }

    const v = student || {};
    const deptOptions = departments.map(d =>
      `<option value="${d.id}" ${v.department_id == d.id ? 'selected' : ''}>${Utils.escHtml(d.name)}</option>`
    ).join('');

    const formHtml = `
      <form id="studentForm" novalidate>
        <div class="form-grid form-grid-3" style="margin-bottom:var(--space-md)">
          ${!isEdit ? `
          <div class="form-group">
            <label class="form-label">Student ID <span class="required">*</span></label>
            <input class="form-control" name="student_id" value="${Utils.escHtml(v.student_id||'')}" placeholder="e.g. STU009" />
            <span class="form-error"></span>
          </div>` : `<div></div>`}
          <div class="form-group">
            <label class="form-label">First Name <span class="required">*</span></label>
            <input class="form-control" name="first_name" value="${Utils.escHtml(v.first_name||'')}" />
            <span class="form-error"></span>
          </div>
          <div class="form-group">
            <label class="form-label">Last Name <span class="required">*</span></label>
            <input class="form-control" name="last_name" value="${Utils.escHtml(v.last_name||'')}" />
            <span class="form-error"></span>
          </div>
        </div>
        <div class="form-grid form-grid-2" style="margin-bottom:var(--space-md)">
          <div class="form-group">
            <label class="form-label">Email <span class="required">*</span></label>
            <input class="form-control" name="email" type="email" value="${Utils.escHtml(v.email||'')}" />
            <span class="form-error"></span>
          </div>
          <div class="form-group">
            <label class="form-label">Phone</label>
            <input class="form-control" name="phone" value="${Utils.escHtml(v.phone||'')}" placeholder="+1 555 0100" />
            <span class="form-error"></span>
          </div>
          <div class="form-group">
            <label class="form-label">Date of Birth</label>
            <input class="form-control" name="date_of_birth" type="date" value="${v.date_of_birth ? v.date_of_birth.split('T')[0] : ''}" />
            <span class="form-error"></span>
          </div>
          <div class="form-group">
            <label class="form-label">Gender <span class="required">*</span></label>
            <select class="form-control" name="gender">
              ${['Male','Female','Other','Prefer not to say'].map(g =>
                `<option value="${g}" ${v.gender===g?'selected':''}>${g}</option>`).join('')}
            </select>
            <span class="form-error"></span>
          </div>
          <div class="form-group">
            <label class="form-label">Department</label>
            <select class="form-control" name="department_id">
              <option value="">— None —</option>
              ${deptOptions}
            </select>
            <span class="form-error"></span>
          </div>
          <div class="form-group">
            <label class="form-label">Enrollment Year</label>
            <input class="form-control" name="enrollment_year" type="number" min="1990" max="${new Date().getFullYear()+1}" value="${v.enrollment_year||''}" />
            <span class="form-error"></span>
          </div>
          <div class="form-group">
            <label class="form-label">Status <span class="required">*</span></label>
            <select class="form-control" name="status">
              ${['Active','Inactive','Graduated','Suspended'].map(s =>
                `<option value="${s}" ${(v.status||'Active')===s?'selected':''}>${s}</option>`).join('')}
            </select>
            <span class="form-error"></span>
          </div>
          <div class="form-group">
            <label class="form-label">GPA</label>
            <input class="form-control" name="gpa" type="number" step="0.01" min="0" max="4" value="${v.gpa||''}" placeholder="0.00 – 4.00" />
            <span class="form-error"></span>
          </div>
        </div>
        <div class="form-group" style="margin-bottom:var(--space-md)">
          <label class="form-label">Address</label>
          <input class="form-control" name="address" value="${Utils.escHtml(v.address||'')}" placeholder="Street address" />
        </div>
        <div class="form-grid form-grid-3">
          <div class="form-group">
            <label class="form-label">City</label>
            <input class="form-control" name="city" value="${Utils.escHtml(v.city||'')}" />
          </div>
          <div class="form-group">
            <label class="form-label">State</label>
            <input class="form-control" name="state" value="${Utils.escHtml(v.state||'')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Postal Code</label>
            <input class="form-control" name="postal_code" value="${Utils.escHtml(v.postal_code||'')}" />
          </div>
        </div>
      </form>`;

    Modal.open({
      heading: isEdit ? `Edit Student — ${Utils.escHtml(v.first_name)} ${Utils.escHtml(v.last_name)}` : 'Add New Student',
      content: formHtml,
      wide: true,
      actions: [
        { label: 'Cancel', cls: 'btn-outline', onClick: Modal.close },
        { label: isEdit ? 'Save Changes' : 'Create Student', cls: 'btn-primary', onClick: () => submitForm(isEdit, id) },
      ],
    });

    // Bind live validation
    const formEl = document.getElementById('studentForm');
    const fieldMap = {
      ...(isEdit ? {} : { student_id: 'student_id' }),
      first_name: 'first_name', last_name: 'last_name',
      email: 'email', phone: 'phone',
      gender: 'gender', status: 'status',
      enrollment_year: 'enrollment_year', gpa: 'gpa',
    };
    Validate.bindLive(formEl, fieldMap);
  };

  const submitForm = async (isEdit, id) => {
    const formEl = document.getElementById('studentForm');
    const fieldMap = {
      ...(isEdit ? {} : { student_id: 'student_id' }),
      first_name: 'first_name', last_name: 'last_name',
      email: 'email', phone: 'phone',
      gender: 'gender', status: 'status',
      enrollment_year: 'enrollment_year', gpa: 'gpa',
    };

    const { valid } = Validate.validateForm(formEl, fieldMap);
    if (!valid) return;

    const fd = new FormData(formEl);
    const body = Object.fromEntries(fd.entries());

    // Clear empty strings so backend treats as null
    Object.keys(body).forEach(k => { if (body[k] === '') delete body[k]; });

    try {
      if (isEdit) {
        await API.students.update(id, body);
        Toast.success('Student updated successfully');
      } else {
        await API.students.create(body);
        Toast.success('Student created successfully');
      }
      Modal.close();
      state.page = 1;
      loadTable();
    } catch (err) {
      if (err.errors?.length) Utils.showFormErrors(err.errors, formEl);
      else Toast.error(err.message);
    }
  };

  // ── Delete ────────────────────────────────────────────────────────────────
  const confirmDelete = (id, name) => {
    Modal.confirm({
      heading: 'Delete Student',
      message: `Are you sure you want to permanently delete <strong>${Utils.escHtml(name)}</strong>? This will also remove all their enrollment records.`,
      confirmLabel: 'Delete Student',
      onConfirm: async () => {
        try {
          await API.students.delete(id);
          Toast.success('Student deleted');
          loadTable();
        } catch (err) {
          Toast.error(err.message);
        }
      },
    });
  };

  return { render };
})();
