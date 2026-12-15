package com.kintaewnee.customer.ui.screens

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable

@Composable fun SpinScreen(pushed: Boolean = false) { Text("จับฉลาก") }
@Composable fun OrdersListScreen() { Text("ออเดอร์") }
@Composable fun ChatsListScreen() { Text("แชท") }
@Composable fun OrderScreen(id: String) { Text(id) }
@Composable fun ChatScreen(id: String) { Text(id) }
@Composable fun NotificationsScreen() { Text("แจ้งเตือน") }
