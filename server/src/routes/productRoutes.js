const express = require('express');
const productController = require('../controllers/productController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { idParamsSchema } = require('../validators/common');
const {
  createProductSchema,
  updateProductSchema,
  listProductsQuerySchema,
} = require('../validators/productValidators');

const router = express.Router();

router.use(authenticate);

router.get('/', validate({ query: listProductsQuerySchema }), productController.listProducts);
router.get('/:id', validate({ params: idParamsSchema }), productController.getProduct);
router.post(
  '/',
  authorize('admin'),
  validate({ body: createProductSchema }),
  productController.createProduct
);
router.put(
  '/:id',
  authorize('admin'),
  validate({ params: idParamsSchema, body: updateProductSchema }),
  productController.updateProduct
);
router.delete(
  '/:id',
  authorize('admin'),
  validate({ params: idParamsSchema }),
  productController.deleteProduct
);

module.exports = router;
