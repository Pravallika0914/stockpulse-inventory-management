const express = require('express');
const orderController = require('../controllers/orderController');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { idParamsSchema } = require('../validators/common');
const {
  createOrderSchema,
  updateOrderStatusSchema,
  cancelOrderSchema,
  listOrdersQuerySchema,
} = require('../validators/orderValidators');

const router = express.Router();

router.use(authenticate);

router.get('/', validate({ query: listOrdersQuerySchema }), orderController.listOrders);
router.get('/:id', validate({ params: idParamsSchema }), orderController.getOrder);
router.post('/', validate({ body: createOrderSchema }), orderController.createOrder);
router.patch(
  '/:id/status',
  validate({ params: idParamsSchema, body: updateOrderStatusSchema }),
  orderController.updateOrderStatus
);
router.post(
  '/:id/cancel',
  validate({ params: idParamsSchema, body: cancelOrderSchema }),
  orderController.cancelOrder
);

module.exports = router;
