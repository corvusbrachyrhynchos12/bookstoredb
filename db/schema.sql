drop database bookstore;
create database bookstore;
use bookstore;
create table if not exists branch (
 branch_id int primary key not null,
 location_Address char(64),
 location_city char(32),
 location_zip int,
 phone_ext int
 );
create table if not exists product_instance (
 product_id int primary key not null,
 stock_date DATE,
 branch_id int,
 constraint fk_branch_id FOREIGN KEY (branch_id)
 REFERENCES branch(branch_id) on delete CASCADE);
create table if not exists vendor (
 vendor_id int primary key not null,
 contract_start date,
 contract_end date,
 contract_file_hash blob
);
create table if not exists product
(
 product_serial int primary key not null,
 display_name varchar(100),
 vendor_id int not null,
 price float not null,
 constraint fk_vendor_id Foreign key (vendor_id)
 references vendor(vendor_id) on delete restrict
);
alter table product_instance  add
(
 product_serial int,
 constraint fk_product_serial foreign key (product_serial)
 references product(product_serial) on delete cascade
);
create table if not exists employee
(
 employee_id int primary key not null,
 employee_name varchar(32),
 branch_id int,
 phone_number int,
 salary float,
 start_date date,
 position_id int,
 supervisor_id int,
 constraint fk_works_at FOREIGN KEY (branch_id)
 references branch(branch_id) on delete cascade,
 constraint fk_supervisor foreign key (supervisor_id)
 references employee(employee_id)
 );
create table if not exists purchase
(
 purchase_id int primary key not null,
 payment_type int,
 timestamp Timestamp,
 cashier_id int,
     product_serial int,
 constraint fk_cashier_id foreign key (cashier_id)
   references employee(employee_id),
 constraint fk_purchase_product_serial foreign key (product_serial)
   references product(product_serial)
);
create table if not exists transaction
(
 transaction_number int primary key not null,
 purchase_id int not null,
 product_id int,
 constraint fk_purchase_id foreign key (purchase_id)
   references purchase(purchase_id),
 constraint fk_product_id_references foreign key (product_id)
   references product_instance(product_id)
);





