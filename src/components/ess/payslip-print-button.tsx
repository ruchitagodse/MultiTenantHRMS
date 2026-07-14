'use client';

export function PayslipPrintButton() {
  return (
    <button
      type="button"
      className="btn-primary print:hidden"
      onClick={() => {
        window.print();
      }}
    >
      Print or save PDF
    </button>
  );
}
