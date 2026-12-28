package com.raisetimeline.backend;

import java.sql.Connection;
import java.util.concurrent.atomic.AtomicInteger;

import org.apache.ibatis.executor.statement.StatementHandler;
import org.apache.ibatis.plugin.Interceptor;
import org.apache.ibatis.plugin.Intercepts;
import org.apache.ibatis.plugin.Invocation;
import org.apache.ibatis.plugin.Signature;

/**
 * MyBatis が実行した SQL の回数を数える（N+1 になっていないことを確かめるため）。
 * テストで Bean として登録すると、MyBatis の自動設定が組み込む。
 */
@Intercepts(@Signature(type = StatementHandler.class, method = "prepare", args = {Connection.class, Integer.class}))
public class QueryCounter implements Interceptor {

	private final AtomicInteger count = new AtomicInteger();

	@Override
	public Object intercept(Invocation invocation) throws Throwable {
		count.incrementAndGet();
		return invocation.proceed();
	}

	/** action の間に実行した SQL の回数。 */
	public int during(Runnable action) {
		int before = count.get();
		action.run();
		return count.get() - before;
	}

}
