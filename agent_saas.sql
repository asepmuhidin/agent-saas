-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Dec 14, 2026 at 09:54 AM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `agent_saas`
--

-- --------------------------------------------------------

--
-- Table structure for table `activity_logs`
--

CREATE TABLE `activity_logs` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `agent_id` bigint(20) UNSIGNED DEFAULT NULL,
  `activity` varchar(150) NOT NULL,
  `description` text DEFAULT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `agents`
--

CREATE TABLE `agents` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `agent_type_id` bigint(20) UNSIGNED NOT NULL,
  `agent_name` varchar(100) NOT NULL,
  `agent_code` varchar(100) NOT NULL,
  `telegram_bot_token_encrypted` text DEFAULT NULL,
  `status` enum('pending','provisioning','active','stopped','failed') DEFAULT 'pending',
  `vps_instance` varchar(150) DEFAULT NULL,
  `configuration` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`configuration`)),
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `agents`
--

INSERT INTO `agents` (`id`, `customer_id`, `agent_type_id`, `agent_name`, `agent_code`, `telegram_bot_token_encrypted`, `status`, `vps_instance`, `configuration`, `created_at`, `updated_at`) VALUES
(5, 1, 1, 'Email Assistant', '86d28c7a-8157-41d8-b860-16c8bd11a4fc', NULL, 'active', NULL, NULL, '2026-12-11 09:10:08', '2026-12-14 03:21:54'),
(6, 3, 1, 'Email Assistant', '9010e9f7-0b86-409e-a77d-ee0f587482a2', NULL, 'active', NULL, NULL, '2026-12-14 03:17:29', '2026-12-14 03:25:15'),
(7, 1, 2, 'WhatsApp Assistant', 'b4cda747-9d46-4d72-b25c-503279b05637', NULL, 'pending', NULL, NULL, '2026-12-14 03:34:42', '2026-12-14 03:34:42');

-- --------------------------------------------------------

--
-- Table structure for table `agent_types`
--

CREATE TABLE `agent_types` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(50) NOT NULL,
  `name` varchar(100) NOT NULL,
  `description` text DEFAULT NULL,
  `status` enum('active','inactive') DEFAULT 'active',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `agent_types`
--

INSERT INTO `agent_types` (`id`, `code`, `name`, `description`, `status`, `created_at`) VALUES
(1, 'email-assistant', 'Email Assistant', 'AI Agent untuk membantu pengelolaan email', 'active', '2026-12-08 03:49:29'),
(2, 'whatsapp-assistant', 'WhatsApp Assistant', 'AI Agent untuk membantu mengelola pesan, membalas pertanyaan, dan melayani pelanggan melalui WhatsApp.', 'active', '2026-12-08 04:37:51'),
(3, 'social-media-assistant', 'Social Media Assistant', 'AI Agent untuk membantu membuat konten, menyusun caption, dan mengelola aktivitas media sosial.', 'inactive', '2026-12-08 04:37:51'),
(4, 'sales-assistant', 'Sales Assistant', 'AI Agent untuk membantu mengelola prospek, melakukan tindak lanjut pelanggan, dan mendukung aktivitas penjualan.', 'inactive', '2026-12-08 04:37:51'),
(5, 'customer-service-assistant', 'Customer Service Assistant', 'AI Agent untuk menjawab pertanyaan pelanggan, memberikan informasi produk, dan menangani permintaan layanan.', 'inactive', '2026-12-08 04:37:51');

-- --------------------------------------------------------

--
-- Table structure for table `customers`
--

CREATE TABLE `customers` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(150) NOT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `customers`
--

INSERT INTO `customers` (`id`, `user_id`, `name`, `phone`, `created_at`, `updated_at`) VALUES
(1, 1, 'Asep Muhidin', 'asep.muhidin@gmail.com', '2026-12-11 08:35:07', '2026-12-11 08:35:07'),
(2, 2, 'Asep Muhidin', '+6281316806705', '2026-12-11 09:01:14', '2026-12-11 09:01:14'),
(3, 3, 'Customer-1', '+6281316806705', '2026-12-14 03:07:53', '2026-12-14 03:07:53'),
(4, 4, 'Dean', '021339439292', '2026-12-14 04:31:35', '2026-12-14 04:31:35');

-- --------------------------------------------------------

--
-- Table structure for table `email_accounts`
--

CREATE TABLE `email_accounts` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `agent_id` bigint(20) UNSIGNED NOT NULL,
  `provider` enum('gmail','imap_smtp') NOT NULL DEFAULT 'imap_smtp',
  `incoming_protocol` enum('imap','pop3') NOT NULL DEFAULT 'imap',
  `email_address` varchar(190) NOT NULL,
  `google_subject` varchar(255) DEFAULT NULL,
  `google_refresh_token_encrypted` text DEFAULT NULL,
  `imap_host` varchar(190) DEFAULT NULL,
  `imap_port` smallint(5) UNSIGNED NOT NULL DEFAULT 993,
  `imap_security` enum('ssl','starttls','none') DEFAULT 'ssl',
  `smtp_host` varchar(190) DEFAULT NULL,
  `smtp_port` smallint(5) UNSIGNED NOT NULL DEFAULT 465,
  `smtp_security` enum('ssl','starttls','none') DEFAULT 'ssl',
  `username` varchar(190) DEFAULT NULL,
  `password_encrypted` text DEFAULT NULL,
  `connection_status` enum('pending','connected','failed') DEFAULT 'pending',
  `last_tested_at` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `email_processing_logs`
--

CREATE TABLE `email_processing_logs` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `agent_id` bigint(20) UNSIGNED NOT NULL,
  `email_account_id` bigint(20) UNSIGNED NOT NULL,
  `provider_message_id` varchar(255) NOT NULL,
  `sender` varchar(255) DEFAULT NULL,
  `subject` varchar(500) DEFAULT NULL,
  `received_at` datetime DEFAULT NULL,
  `preview` text DEFAULT NULL,
  `status` enum('detected','processed','failed') NOT NULL DEFAULT 'detected',
  `error_message` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_email_processing_message` (`agent_id`,`provider_message_id`),
  KEY `idx_email_processing_status` (`agent_id`,`status`),
  CONSTRAINT `fk_email_processing_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_email_processing_account` FOREIGN KEY (`email_account_id`) REFERENCES `email_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `email_ai_results`
--

CREATE TABLE `email_ai_results` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `email_processing_log_id` bigint(20) UNSIGNED NOT NULL,
  `agent_id` bigint(20) UNSIGNED NOT NULL,
  `status` enum('pending','processing','completed','failed') NOT NULL DEFAULT 'pending',
  `summary` text DEFAULT NULL,
  `priority` enum('low','medium','high','urgent') DEFAULT NULL,
  `category` varchar(100) DEFAULT NULL,
  `suggested_action` text DEFAULT NULL,
  `requires_reply` tinyint(1) NOT NULL DEFAULT 0,
  `model` varchar(100) DEFAULT NULL,
  `raw_response` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`raw_response`)),
  `error_message` text DEFAULT NULL,
  `processed_at` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_email_ai_result_processing_log` (`email_processing_log_id`),
  KEY `idx_email_ai_results_agent_status` (`agent_id`,`status`),
  KEY `idx_email_ai_results_priority` (`agent_id`,`priority`),
  CONSTRAINT `fk_email_ai_result_processing_log` FOREIGN KEY (`email_processing_log_id`) REFERENCES `email_processing_logs` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_email_ai_result_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `email_accounts`
--

INSERT INTO `email_accounts` (`id`, `agent_id`, `provider`, `email_address`, `google_subject`, `google_refresh_token_encrypted`, `imap_host`, `imap_port`, `imap_security`, `smtp_host`, `smtp_port`, `smtp_security`, `username`, `password_encrypted`, `connection_status`, `last_tested_at`, `created_at`, `updated_at`) VALUES
(11, 6, 'imap_smtp', 'asep@wahyukartu.com', NULL, NULL, 'imap.wahyukartu.com', 993, 'ssl', 'mail.wahyukartu.com', 465, 'ssl', 'asep@wahyukartu.com', '2d8ca85a39bf514c80bf5bb1:cdd3fe7d738d6cab5c8d35f2b8629019:ad8429bf815957c880e84665', 'connected', '2026-12-14 10:18:55', '2026-12-14 03:18:42', '2026-12-14 03:18:55'),
(12, 5, 'gmail', 'asep.muhidin@gmail.com', '117340780271138134969', '633eacc52582ccad83fa6ad3:c504fe86e5c8175c959e25b5ab44eb86:5e659b40bf17274e43551bc76a1c704dd940428c06303e6e75d33fe110c59463d06ab0f7f11c454736c509b8d8b6bb01be4528a534294420ab58866c0859f426d2c069b1322c66a775d7a080e975e3c5918894b5a0129b323c08f71010f8d4248bed993bfbf4b7f7edee5d307531fde6619acb846e2da23ea1e3e8484f6b35', NULL, 993, 'ssl', NULL, 465, 'ssl', NULL, NULL, 'connected', '2026-12-14 13:52:59', '2026-12-14 06:52:59', '2026-12-14 06:52:59');

-- --------------------------------------------------------

--
-- Table structure for table `password_reset_tokens`
--

CREATE TABLE `password_reset_tokens` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `token_hash` char(64) NOT NULL,
  `expires_at` datetime NOT NULL,
  `used_at` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `password_reset_tokens`
--

INSERT INTO `password_reset_tokens` (`id`, `user_id`, `token_hash`, `expires_at`, `used_at`, `created_at`) VALUES
(1, 1, 'df5fd8596ecda9811119a435ef0e2087bbb959c45c5d82be8348c3cb0fba262f', '2026-12-14 12:55:53', '2026-12-14 11:59:24', '2026-12-14 04:55:53'),
(2, 3, 'fc06a9903e7e22a1f7988fe7002a1eae3b9cea7537034663db81224c380dccdb', '2026-12-14 14:14:37', '2026-12-14 13:15:33', '2026-12-14 06:14:37');

-- --------------------------------------------------------

--
-- Table structure for table `provisioning_logs`
--

CREATE TABLE `provisioning_logs` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `agent_id` bigint(20) UNSIGNED NOT NULL,
  `action` varchar(100) NOT NULL,
  `status` enum('started','success','failed') DEFAULT 'started',
  `message` text DEFAULT NULL,
  `started_at` datetime DEFAULT current_timestamp(),
  `finished_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `subscriptions`
--

CREATE TABLE `subscriptions` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `plan_id` bigint(20) UNSIGNED NOT NULL,
  `status` enum('trial','active','expired','cancelled') DEFAULT 'trial',
  `start_date` date NOT NULL,
  `end_date` date DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `subscription_plans`
--

CREATE TABLE `subscription_plans` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `plan_code` varchar(50) NOT NULL,
  `plan_name` varchar(100) NOT NULL,
  `description` text DEFAULT NULL,
  `price` decimal(15,2) NOT NULL DEFAULT 0.00,
  `billing_period` enum('monthly','yearly') DEFAULT 'monthly',
  `max_agents` int(10) UNSIGNED DEFAULT 1,
  `features` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`features`)),
  `status` enum('active','inactive') DEFAULT 'active',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `subscription_plans`
--

INSERT INTO `subscription_plans` (`id`, `plan_code`, `plan_name`, `description`, `price`, `billing_period`, `max_agents`, `features`, `status`, `created_at`) VALUES
(1, 'testing', 'Testing Plan', 'Paket uji coba AI Agent', 0.00, 'monthly', 1, NULL, 'active', '2026-12-08 03:49:29');

-- --------------------------------------------------------

--
-- Table structure for table `telegram_accounts`
--

CREATE TABLE `telegram_accounts` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `agent_id` bigint(20) UNSIGNED NOT NULL,
  `telegram_user_id` varchar(100) DEFAULT NULL,
  `telegram_username` varchar(100) DEFAULT NULL,
  `chat_id` varchar(100) DEFAULT NULL,
  `link_token` varchar(128) DEFAULT NULL,
  `link_token_expires_at` datetime DEFAULT NULL,
  `connection_status` enum('pending','connected','disconnected') DEFAULT 'pending',
  `connected_at` datetime DEFAULT NULL,
  `last_message_at` datetime DEFAULT NULL,
  `last_error` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `telegram_accounts`
--

INSERT INTO `telegram_accounts` (`id`, `agent_id`, `telegram_user_id`, `telegram_username`, `chat_id`, `link_token`, `link_token_expires_at`, `connection_status`, `connected_at`, `last_message_at`, `last_error`, `created_at`, `updated_at`) VALUES
(1, 5, '5134363857', NULL, '5134363857', NULL, NULL, 'connected', '2026-12-14 15:18:02', NULL, NULL, '2026-12-14 06:58:20', '2026-12-14 08:18:02');

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `email` varchar(150) NOT NULL,
  `password` varchar(255) NOT NULL,
  `role` enum('admin','customer') NOT NULL DEFAULT 'customer',
  `status` enum('pending','active','suspended') NOT NULL DEFAULT 'pending',
  `last_login_at` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`id`, `email`, `password`, `role`, `status`, `last_login_at`, `created_at`, `updated_at`) VALUES
(1, 'asep.muhidin@gmail.com', '$2b$12$wUSPbVeTbbSQLTU7jZKVN.NnoXdr8bmuimrL8DgWpsK4gfBmkjRuK', 'customer', 'active', '2026-12-14 15:51:07', '2026-12-11 08:35:07', '2026-12-14 08:51:07'),
(2, 'asep.muhidin@pelitabangsa.ac.id', '$2b$12$MIoGur1eF5StNrBK8Emqw.vap1.AsBYd4TX8hM6kdyPuyUizbY8bi', 'admin', 'active', '2026-12-14 15:53:08', '2026-12-11 09:01:14', '2026-12-14 08:53:08'),
(3, 'asep@wahyukartu.com', '$2b$12$31DFL3UJqj3G6SPtHUBLI.en8so.ra7xqjD0zKalzzT6.ajuNi7wm', 'customer', 'active', '2026-12-14 15:52:11', '2026-12-14 03:07:53', '2026-12-14 08:52:11'),
(4, 'dean@wahyukartu.com', '$2b$12$RiAEoukX.JfzBrs9s8XeruD8ey1QHWEEsgm/WLTXZv6kPRshFvIXG', 'customer', 'active', '2026-12-14 11:32:37', '2026-12-14 04:31:35', '2026-12-14 04:32:37');

--
-- Indexes for dumped tables
--

--
-- Indexes for table `activity_logs`
--
ALTER TABLE `activity_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_activity_agent` (`agent_id`),
  ADD KEY `idx_activity_customer` (`customer_id`),
  ADD KEY `idx_activity_created` (`created_at`);

--
-- Indexes for table `agents`
--
ALTER TABLE `agents`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `agent_code` (`agent_code`),
  ADD KEY `fk_agents_type` (`agent_type_id`),
  ADD KEY `idx_agents_customer` (`customer_id`),
  ADD KEY `idx_agents_status` (`status`);

--
-- Indexes for table `agent_types`
--
ALTER TABLE `agent_types`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `code` (`code`);

--
-- Indexes for table `customers`
--
ALTER TABLE `customers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uk_customers_user_id` (`user_id`);

--
-- Indexes for table `email_accounts`
--
ALTER TABLE `email_accounts`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `agent_id` (`agent_id`),
  ADD KEY `idx_email_address` (`email_address`);

--
-- Indexes for table `password_reset_tokens`
--
ALTER TABLE `password_reset_tokens`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uk_password_reset_token_hash` (`token_hash`),
  ADD KEY `idx_password_reset_user` (`user_id`);

--
-- Indexes for table `provisioning_logs`
--
ALTER TABLE `provisioning_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_provisioning_agent` (`agent_id`);

--
-- Indexes for table `subscriptions`
--
ALTER TABLE `subscriptions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_subscription_plan` (`plan_id`),
  ADD KEY `idx_subscription_customer` (`customer_id`),
  ADD KEY `idx_subscription_status` (`status`);

--
-- Indexes for table `subscription_plans`
--
ALTER TABLE `subscription_plans`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `plan_code` (`plan_code`);

--
-- Indexes for table `telegram_accounts`
--
ALTER TABLE `telegram_accounts`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `agent_id` (`agent_id`),
  ADD UNIQUE KEY `uk_telegram_account_chat_id` (`chat_id`),
  ADD UNIQUE KEY `uk_telegram_account_link_token` (`link_token`),
  ADD KEY `idx_telegram_user` (`telegram_user_id`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uk_users_email` (`email`),
  ADD KEY `idx_users_role` (`role`),
  ADD KEY `idx_users_status` (`status`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `activity_logs`
--
ALTER TABLE `activity_logs`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `agents`
--
ALTER TABLE `agents`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=8;

--
-- AUTO_INCREMENT for table `agent_types`
--
ALTER TABLE `agent_types`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `customers`
--
ALTER TABLE `customers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `email_accounts`
--
ALTER TABLE `email_accounts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `password_reset_tokens`
--
ALTER TABLE `password_reset_tokens`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `provisioning_logs`
--
ALTER TABLE `provisioning_logs`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `subscriptions`
--
ALTER TABLE `subscriptions`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `subscription_plans`
--
ALTER TABLE `subscription_plans`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `telegram_accounts`
--
ALTER TABLE `telegram_accounts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=19;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `activity_logs`
--
ALTER TABLE `activity_logs`
  ADD CONSTRAINT `fk_activity_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_activity_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `agents`
--
ALTER TABLE `agents`
  ADD CONSTRAINT `fk_agents_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_agents_type` FOREIGN KEY (`agent_type_id`) REFERENCES `agent_types` (`id`);

--
-- Constraints for table `customers`
--
ALTER TABLE `customers`
  ADD CONSTRAINT `fk_customers_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE;

--
-- Constraints for table `email_accounts`
--
ALTER TABLE `email_accounts`
  ADD CONSTRAINT `fk_email_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `password_reset_tokens`
--
ALTER TABLE `password_reset_tokens`
  ADD CONSTRAINT `fk_password_reset_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `provisioning_logs`
--
ALTER TABLE `provisioning_logs`
  ADD CONSTRAINT `fk_provisioning_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `subscriptions`
--
ALTER TABLE `subscriptions`
  ADD CONSTRAINT `fk_subscription_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  ADD CONSTRAINT `fk_subscription_plan` FOREIGN KEY (`plan_id`) REFERENCES `subscription_plans` (`id`);

--
-- Constraints for table `telegram_accounts`
--
ALTER TABLE `telegram_accounts`
  ADD CONSTRAINT `fk_telegram_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
