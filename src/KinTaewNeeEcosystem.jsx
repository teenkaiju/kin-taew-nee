{privateSlipModal && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-white max-w-sm w-full rounded-3xl p-5 space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-full">
                Private R2 Signed URL (หมดอายุใน 04:59)
              </span>
              <button onClick={() => setPrivateSlipModal(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="bg-slate-900 text-white p-4 rounded-2xl space-y-2 text-xs font-mono">
              <div className="text-emerald-400 font-bold">✓ BOT MINI-QR VERIFIED</div>
              <div>Bucket: kintaewnee-private-slips</div>
              <div>Key: {privateSlipModal.r2SlipKey}</div>
              <div>TransRef: {privateSlipModal.transRef}</div>
              <div>Amount: {privateSlipModal.totalAmount.toFixed(2)} THB</div>
            </div>
            <button
              onClick={() => setPrivateSlipModal(null)}
              className="w-full py-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold"
            >
              ปิดหน้าต่างสลิป
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
