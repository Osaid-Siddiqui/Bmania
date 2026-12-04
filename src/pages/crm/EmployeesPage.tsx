import React, { useState } from 'react';
import { Clock, Plus, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../db/dexieDb';
import { useAuth } from '../../contexts/AuthContext';
import { useDataQuery } from '../../hooks/useDataSync';
import { emitDbChange, uid } from '../../services/dataService';
import { formatMoney } from '../../utils/formatCurrency';
import { Modal, PageHeader } from '../../components/common/UiPrimitives';
import type { Employee, ShiftSchedule, UserRole } from '../../types/domain';

export function EmployeesPage() {
  const { user, canAccess } = useAuth();
  const canViewPayroll = canAccess('salaries') || user?.role === 'admin' || user?.role === 'manager';

  const { data } = useDataQuery(
    async () => {
      const [employees, attendance, shifts, salaries, settings] = await Promise.all([
        db.employees.toArray(),
        db.attendance.orderBy('date').reverse().toArray(),
        db.shifts.toArray(),
        db.salaries.toArray(),
        db.settings.get('singleton'),
      ]);
      return { employees, attendance, shifts, salaries, settings };
    },
    { employees: [], attendance: [], shifts: [], salaries: [], settings: undefined }
  );

  const cur = data.settings?.currencySymbol ?? 'PKR ';
  const [tab, setTab] = useState<'directory' | 'attendance' | 'shifts' | 'payroll'>('directory');

  const [empModal, setEmpModal] = useState(false);
  const [eName, setEName] = useState('');
  const [ePhone, setEPhone] = useState('');
  const [eEmail, setEEmail] = useState('');
  const [eTitle, setETitle] = useState('');
  const [eDept, setEDept] = useState<Employee['department']>('Kitchen');
  const [eSalary, setESalary] = useState('55000');
  const [eRole, setERole] = useState<UserRole>('kitchen');

  const [shiftModal, setShiftModal] = useState(false);
  const [shEmpId, setShEmpId] = useState('');
  const [shDay, setShDay] = useState<ShiftSchedule['dayOfWeek']>('Mon');
  const [shStart, setShStart] = useState('09:00');
  const [shEnd, setShEnd] = useState('17:00');
  const [shStation, setShStation] = useState('Grill Line');

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    await db.employees.put({
      id: uid('emp'),
      fullName: eName.trim(),
      phone: ePhone.trim(),
      email: eEmail.trim(),
      address: '',
      jobTitle: eTitle.trim(),
      department: eDept,
      joiningDate: now.split('T')[0],
      salary: Number(eSalary) || 0,
      status: 'Active',
      assignedRole: eRole,
      createdAt: now,
    });
    emitDbChange('employees');
    toast.success('Employee added.');
    setEmpModal(false);
    setEName('');
  };

  const handleClockIn = async (emp: Employee) => {
    const today = new Date().toISOString().split('T')[0];
    const nowTime = new Date().toTimeString().slice(0, 5);
    const existing = data.attendance.find((a) => a.employeeId === emp.id && a.date === today && !a.clockOut);
    if (existing) {
      await db.attendance.update(existing.id, { clockOut: nowTime });
      toast.success(`${emp.fullName} clocked out at ${nowTime}`);
    } else {
      await db.attendance.put({
        id: uid('att'),
        employeeId: emp.id,
        employeeName: emp.fullName,
        date: today,
        clockIn: nowTime,
        clockOut: null,
        status: Number(nowTime.split(':')[0]) > 9 ? 'Late' : 'Present',
        notes: 'Logged from HR console',
      });
      toast.success(`${emp.fullName} clocked in at ${nowTime}`);
    }
    emitDbChange('attendance');
  };

  const handleAddShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = data.employees.find((x) => x.id === (shEmpId || data.employees[0]?.id));
    if (!emp) return;
    await db.shifts.put({
      id: uid('sh'),
      employeeId: emp.id,
      employeeName: emp.fullName,
      dayOfWeek: shDay,
      shiftStart: shStart,
      shiftEnd: shEnd,
      station: shStation,
    });
    emitDbChange('shifts');
    toast.success('Shift assigned.');
    setShiftModal(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Employees & Staff Management"
        subtitle="Staff directory, daily attendance clock in/out, weekly shifts, and payroll."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E7EB] rounded-lg">
              {(['directory', 'attendance', 'shifts', ...(canViewPayroll ? ['payroll'] : [])] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t as typeof tab)}
                  className={`px-3 py-1 text-xs font-medium rounded-md capitalize cursor-pointer ${
                    tab === t ? 'bg-[#111827] text-white' : 'text-[#64748B]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setEmpModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#F97316] text-white hover:bg-[#EA580C] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Employee
            </button>
          </div>
        }
      />

      {tab === 'directory' && (
        <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-[#E5E7EB]">
              <tr className="text-left text-xs text-[#64748B]">
                <th className="py-3 px-4 font-medium">Employee</th>
                <th className="py-3 px-4 font-medium">Title &amp; Department</th>
                <th className="py-3 px-4 font-medium">Role</th>
                <th className="py-3 px-4 font-medium">Status</th>
                {canViewPayroll && user?.role === 'admin' && <th className="py-3 px-4 font-medium text-right">Salary</th>}
                <th className="py-3 px-4 font-medium text-right">Clock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.employees.map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <div className="text-xs font-semibold text-[#111827]">{emp.fullName}</div>
                    <div className="text-[11px] text-[#64748B]">{emp.phone} · {emp.email}</div>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#64748B]">
                    {emp.jobTitle} · {emp.department}
                  </td>
                  <td className="py-3 px-4 text-xs capitalize text-[#111827]">{emp.assignedRole}</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-green-50 text-green-700 border border-green-200">
                      {emp.status}
                    </span>
                  </td>
                  {canViewPayroll && user?.role === 'admin' && (
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                      {formatMoney(emp.salary, cur)}
                    </td>
                  )}
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleClockIn(emp)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E5E7EB] text-xs hover:border-[#F97316] cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5 text-[#F97316]" />
                      Clock In/Out
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'attendance' && (
        <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E7EB]">
              <tr className="text-left text-[#64748B]">
                <th className="py-3 px-4 font-medium">Employee</th>
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Clock In</th>
                <th className="py-3 px-4 font-medium">Clock Out</th>
                <th className="py-3 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.attendance.map((a) => (
                <tr key={a.id}>
                  <td className="py-2.5 px-4 font-semibold text-[#111827]">{a.employeeName}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums">{a.date}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums">{a.clockIn}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums">{a.clockOut ?? 'On Shift'}</td>
                  <td className="py-2.5 px-4">
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${a.status === 'Late' ? 'bg-amber-50 text-amber-800' : 'bg-green-50 text-green-700'}`}>
                      {a.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'shifts' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setShEmpId(data.employees[0]?.id ?? '');
                setShiftModal(true);
              }}
              className="px-3.5 py-2 rounded-lg bg-[#111827] text-white text-xs font-medium cursor-pointer"
            >
              + Assign Shift
            </button>
          </div>
          <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-[#E5E7EB]">
                <tr className="text-left text-[#64748B]">
                  <th className="py-3 px-4 font-medium">Day</th>
                  <th className="py-3 px-4 font-medium">Employee</th>
                  <th className="py-3 px-4 font-medium">Station</th>
                  <th className="py-3 px-4 font-medium">Hours</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.shifts.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 px-4 font-semibold">{s.dayOfWeek}</td>
                    <td className="py-2.5 px-4">{s.employeeName}</td>
                    <td className="py-2.5 px-4 text-[#64748B]">{s.station}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums">{s.shiftStart} – {s.shiftEnd}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'payroll' && canViewPayroll && (
        <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E7EB]">
              <tr className="text-left text-[#64748B]">
                <th className="py-3 px-4 font-medium">Employee</th>
                <th className="py-3 px-4 font-medium">Month</th>
                <th className="py-3 px-4 font-medium text-right">Base</th>
                <th className="py-3 px-4 font-medium text-right">Bonuses</th>
                <th className="py-3 px-4 font-medium text-right">Net Pay</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.salaries.map((sal) => (
                <tr key={sal.id}>
                  <td className="py-2.5 px-4 font-semibold text-[#111827]">{sal.employeeName}</td>
                  <td className="py-2.5 px-4 font-mono">{sal.month}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatMoney(sal.baseSalary, cur)}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatMoney(sal.bonuses, cur)}</td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">{formatMoney(sal.netPay, cur)}</td>
                  <td className="py-2.5 px-4">
                    <span className={`px-2 py-0.5 rounded font-medium ${sal.status === 'Paid' ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-800'}`}>
                      {sal.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    {sal.status === 'Pending' && user?.role === 'admin' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await db.salaries.update(sal.id, {
                            status: 'Paid',
                            paymentDate: new Date().toISOString().split('T')[0],
                          });
                          emitDbChange('salaries');
                          toast.success(`Marked salary paid for ${sal.employeeName}`);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#16A34A] text-white font-medium cursor-pointer"
                      >
                        <UserCheck className="w-3 h-3" />
                        Mark Paid
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={empModal} onClose={() => setEmpModal(false)} title="Add Employee" maxWidth="max-w-md">
        <form onSubmit={handleAddEmployee} className="space-y-3 text-xs">
          <input type="text" required value={eName} onChange={(e) => setEName(e.target.value)} placeholder="Full Name" className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          <div className="grid grid-cols-2 gap-2">
            <input type="tel" required value={ePhone} onChange={(e) => setEPhone(e.target.value)} placeholder="Phone" className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
            <input type="email" value={eEmail} onChange={(e) => setEEmail(e.target.value)} placeholder="Email" className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="text" required value={eTitle} onChange={(e) => setETitle(e.target.value)} placeholder="Job Title" className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
            <select value={eDept} onChange={(e) => setEDept(e.target.value as Employee['department'])} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white">
              <option value="Kitchen">Kitchen</option>
              <option value="Front of House">Front of House</option>
              <option value="Management">Management</option>
              <option value="Delivery">Delivery</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select value={eRole} onChange={(e) => setERole(e.target.value as UserRole)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white">
              <option value="kitchen">Kitchen Staff</option>
              <option value="cashier">Cashier</option>
              <option value="manager">Manager</option>
              <option value="admin">Admin</option>
            </select>
            <input type="number" required value={eSalary} onChange={(e) => setESalary(e.target.value)} placeholder="Monthly Salary" className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEmpModal(false)} className="px-4 py-2 rounded-lg border border-[#E5E7EB]">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#F97316] text-white font-semibold">Save Employee</button>
          </div>
        </form>
      </Modal>

      <Modal open={shiftModal} onClose={() => setShiftModal(false)} title="Assign Shift" maxWidth="max-w-sm">
        <form onSubmit={handleAddShift} className="space-y-3 text-xs">
          <select value={shEmpId} onChange={(e) => setShEmpId(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white">
            {data.employees.map((e) => (
              <option key={e.id} value={e.id}>{e.fullName}</option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select value={shDay} onChange={(e) => setShDay(e.target.value as ShiftSchedule['dayOfWeek'])} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white">
              {(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const).map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <input type="text" value={shStation} onChange={(e) => setShStation(e.target.value)} placeholder="Station" className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="time" value={shStart} onChange={(e) => setShStart(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
            <input type="time" value={shEnd} onChange={(e) => setShEnd(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#F97316] text-white font-semibold">Save Shift</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
