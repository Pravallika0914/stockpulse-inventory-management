const asyncHandler = require('../utils/asyncHandler');
const orderService = require('../services/orderService');

const listOrders = asyncHandler(async (req, res) => {
  const result = await orderService.listOrders(req.query);
  res.status(200).json({
    success: true,
    data: result.items,
    pagination: result.pagination,
  });
});

const getOrder = asyncHandler(async (req, res) => {
  const order = await orderService.getOrderById(req.params.id);
  res.status(200).json({
    success: true,
    data: order,
  });
});

const createOrder = asyncHandler(async (req, res) => {
  const order = await orderService.createOrder(req.body, req.user._id);
  res.status(201).json({
    success: true,
    data: order,
  });
});

const updateOrderStatus = asyncHandler(async (req, res) => {
  const order = await orderService.updateOrderStatus(req.params.id, req.body, req.user._id);
  res.status(200).json({
    success: true,
    data: order,
  });
});

const cancelOrder = asyncHandler(async (req, res) => {
  const order = await orderService.cancelOrder(req.params.id, req.body || {}, req.user._id);
  res.status(200).json({
    success: true,
    data: order,
  });
});

module.exports = {
  listOrders,
  getOrder,
  createOrder,
  updateOrderStatus,
  cancelOrder,
};
