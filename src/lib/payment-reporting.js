const amount = value => Number.isFinite(Number(value)) && Number(value) >= 0 ? Math.round(Number(value)) : 0;
export function paymentOrderSummary(orders) {
  const paid = orders.filter(order => order.status === 'paid');
  const sum = rows => rows.reduce((total, order) => total + amount(order.amount_cents), 0) / 100;
  const live = paid.filter(order => order.mode === 'live' && order.refund_status !== 'refunded');
  const test = paid.filter(order => order.mode === 'test');
  return {
    liveReceipts: sum(live),
    liveBookingReceipts: sum(live.filter(order => order.product === 'booking')),
    liveSubscriptionReceipts: sum(live.filter(order => ['student', 'parent', 'tutor_pro'].includes(order.product))),
    testPayments: test.length,
    testPaymentValue: sum(test),
    testRefundedValue: sum(test.filter(order => order.refund_status === 'refunded')),
    testRefundsAwaitingConfirmation: 0 // Yoco does not process refunds for test checkouts.,
  };
}
export function bookingActivitySummary(bookings) {
  const test = bookings.filter(booking => booking.payment_status === 'test_paid' || (booking.payment_mode === 'test' && booking.payment_status === 'refunded'));
  return {
    total: bookings.length,
    confirmed: bookings.filter(booking => booking.status === 'confirmed').length,
    completed: bookings.filter(booking => booking.status === 'completed').length,
    cancelled: bookings.filter(booking => booking.status === 'cancelled').length,
    testPayments: test.length,
    testPaymentValue: test.reduce((total, booking) => total + amount(Number(booking.amount) * 100), 0) / 100,
    testRefunds: test.filter(booking => booking.payment_status === 'refunded').length,
  };
}
export async function loadPaymentOrders(client, signal) {
  const orders = [];
  const seen=new Set();
  for (let start = 0; ; start += 500) {
    if(signal?.aborted)throw new Error('Payment report cancelled');
    let query=client.from('payment_orders').select('id,product,status,mode,amount_cents,refund_status').order('created_at', {ascending: false}).order('id').range(start, start + 499);
    if(signal)query=query.abortSignal(signal);
    const {data,error}=await query;
    if (error) throw error;
    if(!Array.isArray(data))throw new Error('Payment report unavailable');
    for(const row of data){
      if(!row?.id||seen.has(row.id)||row.amount_cents===null||row.amount_cents===undefined||row.amount_cents===''||!Number.isSafeInteger(Number(row.amount_cents))||Number(row.amount_cents)<0)throw new Error('Payment report contains incomplete or changed records');
      seen.add(row.id);orders.push(row);
    }
    if(data.length<500)return orders;
  }
}
