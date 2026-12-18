const staffClients = new Set();
const trackClients = new Map(); // order_code -> Set<Response>

export function registerStaffClient(res) {
  staffClients.add(res);
  res.on('close', () => {
    staffClients.delete(res);
  });
}

export function registerTrackClient(orderCode, res) {
  if (!trackClients.has(orderCode)) {
    trackClients.set(orderCode, new Set());
  }
  const group = trackClients.get(orderCode);
  group.add(res);
  res.on('close', () => {
    group.delete(res);
    if (group.size === 0) {
      trackClients.delete(orderCode);
    }
  });
}

function writeSse(res, eventName, payload) {
  try {
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  } catch {
    // client disconnected
  }
}

export function broadcastStaff(eventName, payload) {
  for (const res of staffClients) {
    writeSse(res, eventName, payload);
  }
}

export function broadcastOrderTrack(order) {
  if (!order?.order_code) return;
  const group = trackClients.get(order.order_code);
  if (!group) return;
  const safePayload = {
    order_code: order.order_code,
    order_status: order.order_status,
    payment_status: order.payment_status,
    updated_at: order.updated_at,
  };
  for (const res of group) {
    writeSse(res, 'order_updated', safePayload);
  }
}
