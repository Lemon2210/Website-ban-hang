import React, { useEffect, useMemo, useState } from 'react';
import { Tabs, Tab, Row, Col, Card } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import api from '../api';

import aokhoacImg from '../assets/images/categories/nam/aokhoac.png';
import aodaitayImg from '../assets/images/categories/nam/aotaydai.png';
import poloImg from '../assets/images/categories/nam/polo.png';
import somiImg from '../assets/images/categories/nam/somi.png';
import athunImg from '../assets/images/categories/nam/aothun.png';
import hoodieImg from '../assets/images/categories/nam/hoodie.png';
import quanshortImg from '../assets/images/categories/nam/quanshort.jpg';
import tatvoImg from '../assets/images/categories/phukien/tatvo.jpg';
import nuthethaoImg from '../assets/images/categories/nu/nuthethao.png';
import quanthethaoImg from '../assets/images/categories/nu/nuquanthethao.png';
import hoodienuImg from '../assets/images/categories/nu/hoodienu.png';
import braleggingsImg from '../assets/images/categories/nu/bra.png';
import vaythethaoImg from '../assets/images/categories/nu/vaynu.png';
import vaydamImg from '../assets/images/categories/nu/nudam.png';

const normalize = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

const CATEGORY_IMAGES = {
  'ao': athunImg,
  'ao khoac': aokhoacImg,
  'ao dai tay': aodaitayImg,
  'ao polo': poloImg,
  'so mi': somiImg,
  'ao so mi': somiImg,
  'ao thun': athunImg,
  'ao hoodie': hoodieImg,
  'hoodie': hoodieImg,
  'hoodie & sweater': hoodieImg,
  'quan short': quanshortImg,
  'quan': quanshortImg,
  'tat/vo': tatvoImg,
  'tat': tatvoImg,
  'vo': tatvoImg,
  'ao the thao': nuthethaoImg,
  'quan the thao': quanthethaoImg,
  'hoodie & sweater nu': hoodienuImg,
  'bra & leggings': braleggingsImg,
  'vay the thao': vaythethaoImg,
  'vay dam': vaydamImg,
};

function CategoryTabs() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const { data } = await api.get('/categories');
        setCategories(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error('Lỗi tải danh mục:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchCategories();
  }, []);

  const roots = useMemo(() => {
    const rootList = categories.filter((item) => !item.parent);
    return rootList.map((root) => ({
      ...root,
      children: categories.filter((item) => {
        const parentId = item.parent?._id || item.parent;
        return parentId && String(parentId) === String(root._id);
      }),
    }));
  }, [categories]);

  if (loading) {
    return (
      <Row className="g-3 justify-content-center" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Col key={i} xs={6} md={4} lg={2}>
            <div className="category-tile-skeleton skeleton-shimmer" />
          </Col>
        ))}
      </Row>
    );
  }

  if (roots.length === 0) {
    return null;
  }

  return (
    <Tabs
      defaultActiveKey={roots[0]._id}
      id="category-tabs"
      className="category-underline-tabs mb-4 justify-content-center"
    >
      {roots.map((root) => {
        const items = root.children.length > 0 ? root.children : [root];
        return (
          <Tab key={root._id} eventKey={root._id} title={root.name}>
            <Row className="g-3 justify-content-center">
              {items.map((item) => {
                const isChild = item._id !== root._id;
                const image = CATEGORY_IMAGES[normalize(item.name)];
                const to = isChild
                  ? `/search?category=${root._id}&subCategory=${item._id}`
                  : `/search?category=${root._id}`;
                return (
                  <Col key={item._id} xs={6} sm={4} md={3} lg={2}>
                    <Link to={to} className="text-decoration-none d-block h-100">
                      <Card className="category-tile border-0 text-center h-100 overflow-hidden">
                        <div className="category-tile-img-wrap">
                          {image ? (
                            <Card.Img
                              variant="top"
                              src={image}
                              alt={item.name}
                              loading="lazy"
                              className="category-tile-img"
                            />
                          ) : (
                            <div className="category-tile-placeholder" aria-hidden="true">
                              {item.name.charAt(0).toUpperCase()}
                            </div>
                          )}
                        </div>
                        <Card.Body className="py-2 px-2">
                          <Card.Title as="h6" className="category-tile-title fw-bold mb-0">
                            {item.name}
                          </Card.Title>
                        </Card.Body>
                      </Card>
                    </Link>
                  </Col>
                );
              })}
            </Row>
          </Tab>
        );
      })}
    </Tabs>
  );
}

export default CategoryTabs;
